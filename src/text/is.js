// @ts-check
/* Every Icelandic word the player sees, in one place so it can be proofread.
   Keys are English. Text marked // CHECK has not been approved by the owner yet. */
export const T = {
  title: 'RobotAmI',
  start: 'Byrja',                                   // CHECK
  // the start's steps under the title (src/core/start.js), and why it starts again when the game had to restart itself
  startFiles: 'Sæki skrár…',                        // CHECK  "fetching the files"
  startWorkshop: 'Opna verkstæðið…',                // CHECK  "opening the workshop"
  startGraphics: 'Augnablik…',                      // CHECK  "just a moment…" (the graphics are prepared – over a minute the first time on an old iPad)
  startLighter: 'Prófa léttari grafík…',            // CHECK  "trying lighter graphics" (the game restarts itself after the graphics failed)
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
    arrangeHello: 'Dragðu hlutina þangað sem þú vilt!', // CHECK  "drag the things where you want!" (Brautasmiðja opens)
    hallFull: 'Salurinn er fullur!',                // CHECK  "the hall is full!" (Brautasmiðja: no room for one more – taking one away makes room)
    servoTip: 'Pikkaðu á tölu til að velja servó!', // CHECK  "tap a number to choose a servo" (a robot with 2+ servos, after he first moves the arm)
    noPowerWheels: 'Hjólin fá ekki rafmagn!',      // CHECK  he drives with the wheels' wire unplugged
    noPowerArm: 'Servóið fær ekki rafmagn!',       // CHECK  he moves the arm with the servo's wire unplugged
    noPowerClaw: 'Klóin fær ekki rafmagn!',        // CHECK  he moves the claw with its wire unplugged
    noPowerBoost: 'Loftþotan fær ekki rafmagn!',   // CHECK  "the air jet gets no power": he holds the boost button, no booster has a wire
    noPowerThrow: 'Kastarinn fær ekki rafmagn!',   // CHECK  "the thrower gets no power": he presses the throw button, no Kastari has a wire
    noPowerPen: 'Penninn fær ekki rafmagn!',       // CHECK  "the pen gets no power": the pen arm has no wire, so it can't go down
    penHigh: 'Penninn nær ekki niður á gólfið.',   // CHECK  "the pen doesn't reach down to the floor": the pen is down, the robot drives, no line (too high, turned, upside down)
    penHighWhy: 'Settu hann neðar – eða snúðu honum!', // CHECK  the why, a moment later: "put it lower – or turn it!"
    boostTip: 'Haltu þotunni inni – vúúss!',        // CHECK  "hold the jet button – whoosh!" (the first times in the hall with a booster)
    powerBack: 'Rafmagnið er komið! Vel gert.',     // CHECK  a wire plugged back in
    powerSag: 'Úff! Allt verður hægt.',             // CHECK  "oof! everything gets slow" (the parts ask a source for more than it can give at once)
    powerSagWhy: 'Of margir drekka úr sömu rafhlöðu.', // CHECK  the why, after it: "too many drink from the same battery" (lesson 65)
    powerSagSolar: 'Sólarsellan gefur bara lítið í einu.', // CHECK  the why when a solar cell sags: "the solar cell only gives a little at a time" (it is too weak even for one wheel motor)
    powerFuse: 'Púff! Öryggið hvílir sig.',         // CHECK  "poof! the fuse is resting" (far too much at once: the source rests for 3 s)
    powerFuseWhy: 'Of mikið í einu. Bættu við rafhlöðu.', // CHECK  the why: "too much at once. Add a battery."
    powerWeak: 'Þessi hluti er máttlaus.',          // CHECK  "this part is feeble" (its source's ⚡ is lower than the part's)
    powerWeakWhy: 'Hann þarf sterkari rafhlöðu.',   // CHECK  the why: "it needs a stronger battery"
    powerHot: 'Heitt! Of sterkt rafmagn.',          // CHECK  "hot! the power is too strong" (a source two ⚡ over the part: turbo, then it runs hot and cools for 2 s; lesson 64)
    powerHotWhy: 'Veikari rafhlaða passar betur.',  // CHECK  the why: "a weaker battery fits better"
    powerEmpty: 'Rafhlaðan er tóm. Stoppaðu smá!',  // CHECK  "the battery is empty. Stop for a bit!" (its parts crawl until the robot has stood still ~3 s)
    powerEmptyWhy: 'Hún fyllist þegar vélmennið hvílist.', // CHECK  the why: "it fills up while the robot rests"
    powerEmptySolar: 'Sólarsellan safnar ljósi. Bíddu aðeins.', // CHECK  the why for a solar cell: "the solar cell gathers light. Wait a little."
    tipped: 'Valt! Ýttu á hringinn – þá stendur það.', // CHECK  "tipped! press the ring – then it stands" – the robot lies on its side (the start-again button); 7 words
    wild: 'Úps! Ég setti vélmennið aftur á byrjunarreit.', // CHECK  "oops! I put the robot back on the start square" – the physics went wild and the robot was put back
    tooHeavy: 'Of þungt fyrir þennan arm.',          // CHECK  "too heavy for this arm" (a servo strains to lift, or the robot tips over instead)
    tooHeavyLong: 'Langur armur – þungt að halda. Prófaðu styttri!', // CHECK  the why, after it: "a long arm – heavy to hold. try a shorter one!" (the arm is a long arm; lesson 33 "Stuttur eða langur?")
    tooHeavyFar: 'Þungt langt úti. Lyftu léttari hlut.', // CHECK  the why, after it, for any other arm: "heavy far out – lift something lighter"
    strongServoSoon: 'Kannski kemur sterkara servó í kassanum!', // CHECK  the third step after a Servó fell behind (too weak, not tipping), while the Kraftservó's gift is still ahead: "maybe a stronger servo comes in the crate!"
    strongServoTry: 'Prófaðu Kraftservóið!',         // CHECK  …and once its gift is opened: "try the strong servo!"
    lean: 'Hann hallar!',                            // CHECK  "it's leaning!" (the robot leans far over on its wheels for a moment, in the hall)
    leanFast: 'Of hratt! Farðu hægar eða byggðu lægra.', // CHECK  the why, when it was being driven: "too fast! go slower or build lower"
    leanFar: 'Þungt langt úti. Prófaðu styttri arm!', // CHECK  the why, when it stood still with an arm: "heavy far out. try a shorter arm!"
    dance: 'Diskó! Vélmennið þitt kann að dansa!', // CHECK  he tapped the dance button
    hallClosed: 'Prófunarsalurinn opnast ekki núna.', // CHECK  the physics engine could not start (RA-F01)
    goal: 'Mark! Boltinn fór inn!',                 // CHECK  the ball went into the goal in the test hall
    throwRing: 'Beint í hringinn!',                 // CHECK  "right in the ring!" – a thrown ball came down in a target ring on the floor (now and then)
    throwBin: 'Ofan í körfuna!',                    // CHECK  "down into the bin!" – a ball dropped into a bin (now and then)
    throwEmpty: 'Sæktu bolta í rekkann!',           // CHECK  "fetch a ball from the rack!" – he threw with an empty cup (the callout points at the rack)
    geysir: 'Gufan úr Geysi skaut vélmenninu upp!', // CHECK  the Geysir pad threw the robot up (said the first time)
    wow: 'Vá! Vélmennið flýgur!',                   // CHECK  big air off a ramp (slow motion)
    seesaw: 'Vegasalt! Þyngdin veltir því.',        // CHECK  the robot tipped the seesaw over (said the first time in a visit): "seesaw! the weight tips it"
    ice: 'Hált! Hjólin renna á svellinu.',          // CHECK  the robot slides on the ice strip (said the first time in a visit): "slippery! the wheels slide on the ice"
    held: 'Hann hélt! Alla leið upp!',              // CHECK  "it held! all the way up!" – a robot stood at the top of the tilt table (the meter shows 14 ★)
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
    swapped: 'Skipt! Nýi hluturinn kom í staðinn.',  // CHECK  "swapped! the new part came in its place" (after the first part he drops on one of its kind)
    giftFitted: 'Komið á! Ýttu á Prófa!',            // CHECK  "it's on! press Prófa!" ("Prófa núna" fitted a gift's part on his robot; points at Prófa)
    full: 'Vélmennið er fullsmíðað!',                 // CHECK  "the robot is fully built!" (the part limit, 30 – no number for him)
    ports: 'Heilinn ræður ekki við fleiri!',         // CHECK  "the brain can't handle any more!" (one more part that uses power than the brain runs; with the brain icon, no number)
    portsWheel: 'Settu hjólið við hin hjólin!',      // CHECK  "put the wheel by the other wheels" (a wheel past the brain's ports: on a side of wheels it shares their plug; with the wheel icon)
    bigBrainSoon: 'Kannski kemur stærri heili í kassanum!', // CHECK  "maybe a bigger brain comes in the crate!" (2 s after "ports", once a session, while Ofurheili's gift is ahead)
    bigBrainTry: 'Prófaðu Ofurheilann!',             // CHECK  "try the super brain!" (the same, once he has it, on a robot with Heili)
    brainSwapped: 'Nýr heili – allt fylgir með!',    // CHECK  "a new brain – everything comes along!" (after he drops one brain on the other)
    oneBrain: 'Eitt vélmenni, einn heili!',          // CHECK  "one robot, one brain!" (a second brain)
    noSide: 'Hinum megin er ekkert laust pláss.',    // CHECK  "there's no free spot on the other side" (mirror can't)
    socketTaken: 'Eitthvað situr þarna nú þegar.',   // CHECK  "something already sits there"
    baseStays: 'Botninn ber allt hitt – hann er kyrr.', // CHECK  "the base carries everything else – it stays" (the first part can't be turned, mirrored or taken off)
    allWired: 'Allt er tengt!',                     // CHECK  "everything is plugged in!" (wiring opens and no part lacks power; with a ✓)
    wireSame: 'Tengdu gult tengi við blátt!',       // CHECK  "connect a gold port to a blue one" (two ports of one colour)
    needWireWheels: 'Hjólin vantar rafmagn!',       // CHECK  "the wheels need power" (wiring opens, the wheels have no wire)
    needWireArm: 'Servóið vantar rafmagn!',         // CHECK  the same for a servo
    needWireClaw: 'Klóna vantar rafmagn!',          // CHECK  the same for a claw
    needWire: 'Þennan hlut vantar rafmagn!',        // CHECK  the same for any other part that uses power
    garageTip: 'Hér búa vélmennin þín!',             // CHECK  "here live your robots!" (when the garage first opens)
    garageFull: 'Bílskúrinn er fullur! Hentu einu fyrst.', // CHECK  "the garage is full! throw one away first" (12 robots)
    lastRobot: 'Síðasta vélmennið verður að vera kyrrt!', // CHECK  "the last robot must stay!" (he can't throw away his only robot)
    pickBase: 'Veldu botn fyrir nýja vélmennið!',    // CHECK  "choose a base for the new robot"
    newRobot: 'Nýtt vélmenni! Prófaðu það!',         // CHECK  "a new robot! try it!" (it comes ready to drive; Hannes points at Prófa, D-104)
    copied: 'Afrit! Breyttu því eins og þú vilt.',   // CHECK  "a copy! change it as you like"
    binned: 'Í ruslið! Þú getur sótt það aftur.',    // CHECK  "into the bin! you can fetch it back"
    restored: 'Komið aftur úr ruslinu!',              // CHECK  "back from the bin!"
    unknownBase: 'Ég þekki ekki botninn á þessu.',    // CHECK  "I don't know this one's base" (a robot from a newer game: B-013)
    codeShown: 'Sendu kóðann til vinar!',             // CHECK  "send the code to a friend!"
    codeCopied: 'Kóðinn er kominn í minnið!',         // CHECK  "the code is copied" (on the clipboard)
    codeIn: 'Vélmennið kom með kóðanum!',             // CHECK  "the robot came with the code!" (a pasted code made a robot)
    giftRobot: 'Hann er þinn! Ýttu á Prófa.',          // CHECK  "he is yours! press Test." (a robot from a gift came onto the pad)
    codeBad: 'Þessi kóði virkar ekki. Prófaðu aftur!', // CHECK  "this code doesn't work. try again!" (RA-S07)
    codeEmpty: 'Límdu fyrst kóða í reitinn.',         // CHECK  "paste a code into the field first" (Sækja with an empty field)
    nameNew: 'Flott nafn!',                           // CHECK  "cool name!" (after he named a robot or spun the name machine)
    awake: 'Ég er hér!',                              // CHECK  "I'm here!" (a tap on calm Hannes's face wakes him)
    resting: 'Rólegur Hannes. Pikkaðu til að vekja.', // CHECK  "calm Hannes. tap to wake." (a tap on his face made him calm: sleeping cap, Zzz)
    explainShop: 'Smíðaðu, málaðu – eða ýttu á Prófa!', // CHECK  "build, paint – or press Test!" (asked in the workshop, no screen open)
    armTip: 'Hringur með örvum lætur arminn lyftast!', // CHECK  "a ring with arrows makes the arm lift!" (the first time he picks up an arm in the build screen)
    // asked in the build screen with nothing chosen: one small next goal (src/workshop/goal.js)
    goalBattery: 'Settu rafhlöðu á!',               // CHECK  "put a battery on!" (a part uses power and the robot has no power source: nothing to wire from – also in Víra and, after "no power", in the hall)
    goalArm: 'Settu arm á vélmennið!',               // CHECK  "put an arm on the robot!"
    goalTool: 'Settu kló á endann!',                 // CHECK  "put a claw on the end!" (an arm with nothing on its end)
    goalWire: 'Tengdu vír í Víra!',                  // CHECK  "connect a wire in Víra!" (a part that uses power has no wire)
    goalDrive: 'Prófaðu að keyra!',                  // CHECK  "try driving!" (nothing missing)
    goalBalance: 'Komdu punktinum inn í formið!',    // CHECK  "get the dot into the shape!" (the robot tips: the weight view opens with it)
    // the weight view in the build screen (src/workshop/weight.js)
    gearTip: 'Hratt er fljótt. Sterkt ýtir fast!', // CHECK  "Hratt is quick. Sterkt pushes hard!" (the first time he gives a wheel a gear – once, never again)
    weightTip: 'Punkturinn inni í forminu? Þá stendur það!', // CHECK  "the dot inside the shape? then it stands!" (the first times he opens the weight view)
    tipsRest: 'Þungt öðrum megin – það veltur!',     // CHECK  "heavy on one side – it tips!" (a change made the robot tip as it stands)
    tipsArm: 'Armurinn getur velt vélmenninu!',      // CHECK  "the arm can tip the robot over!" (a change made it tip once an arm swings out)
    // the garden in the test hall (Garðsláttur, src/sim/garden.js)
    mowStart: 'Sláðu grasið – ekki blómin!',          // CHECK  "mow the grass – not the flowers!" (he starts the garden)
    mowNeed: 'Settu sláttuvél framan á vélmennið!',   // CHECK  "put a mower on the front of the robot!" (no free spot facing forward to lend one)
    mowLent: 'Hér er sláttuvél að láni!',             // CHECK  "here's a mower on loan!" (his robot has none: it borrows one for the garden)
    mowHit: 'Æ! Blómið meiddist.',                    // CHECK  "ouch! the flower got hurt" (the blade went over a flower; it grows back)
    mowHitWhy: 'Hægar! Keyrðu í kringum blómin.',     // CHECK  the why, after it: "slower! drive round the flowers"
    mowHigh: 'Blaðið nær ekki niður í grasið.',       // CHECK  "the blade doesn't reach down into the grass" (a spinning mower over the bed, too high to cut)
    noPowerMower: 'Sláttuvélin fær ekki rafmagn!',    // CHECK  "the mower gets no power" (over the bed with its wire unplugged)
    mowStar1: 'Stjarna! Haltu áfram að slá.',          // CHECK  "a star! keep on mowing" (★: some of the grass mowed)
    mowStar2: 'Allt grasið slegið! Vel gert!',         // CHECK  "all the grass mowed! well done!" (★★, a flower was hit on the way)
    mowStar3: 'Ekkert blóm meiddist! Þrjár stjörnur!', // CHECK  "no flower got hurt! three stars!" (★★★)
    // Hannes's wish of the day (src/rewards/wishes.js): one a day, said once as he comes into the workshop; the star
    // button by the magnifier says it again
    wishHill: 'Geturðu keyrt upp brekkuna?',          // CHECK  "can you drive up the hill?" (onto the ramp hill's flat top)
    wishPins: 'Geturðu fellt fimm keilur?',           // CHECK  "can you knock down five pins?"
    wishGoal: 'Geturðu skorað mark með boltanum?',    // CHECK  "can you score a goal with the ball?"
    wishGeysir: 'Geturðu látið Geysi skjóta vélmenninu upp?', // CHECK  "can you let the Geysir shoot the robot up?"
    wishDominoes: 'Geturðu fellt alla dómínókubbana?', // CHECK  "can you knock down all the dominoes?" (all but two)
    wishFar: 'Geturðu keyrt tuttugu reiti í einu?',   // CHECK  "can you drive twenty squares in one go?" (the squares meter, until "start again")
    wishMoon: 'Geturðu keyrt tíu reiti á Tunglinu?',  // CHECK  "can you drive ten squares on the Moon?"
    wishDance: 'Geturðu látið vélmennið dansa?',      // CHECK  "can you make the robot dance?" (the whole dance)
    wishSpin: 'Geturðu snúið vélmenninu heilan hring?', // CHECK  "can you turn the robot a whole circle?"
    wishPaint: 'Geturðu málað allt vélmennið í einum lit?', // CHECK  "can you paint the whole robot one colour?"
    wishHorn: 'Geturðu sett flautu á og flautað?',    // CHECK  "can you put a horn on and honk?"
    wishBoost: 'Geturðu þotið áfram með loftþotunni?', // CHECK  "can you zoom ahead with the air jet?" (a second of boost)
    wishBubbles: 'Geturðu blásið sápukúlur í salnum?', // CHECK  "can you blow soap bubbles in the hall?"
    wishStrike: 'Geturðu fellt allar tíu með bolta?', // CHECK  "can you knock down all ten with a ball?" (the robot driving through them doesn't count)
    wishCrate: 'Geturðu ýtt kassa á byrjunarreitinn?', // CHECK  "can you push a crate onto the start square?"
    wishMoonJump: 'Geturðu stokkið hátt á Tunglinu?',  // CHECK  "can you jump high on the Moon?" (big air or the Geysir, on the Moon)
    wishRampJump: 'Geturðu stokkið af stökkpallinum?', // CHECK  "can you jump off the jump ramp?" (big air, on any world)
    wishMarsHill: 'Geturðu keyrt upp brekkuna á Mars?', // CHECK  "can you drive up the hill on Mars?"
    wishLift: 'Geturðu lyft keilu með klónni?',       // CHECK  "can you lift a pin with the claw?"
    wishWheels: 'Geturðu smíðað vélmenni á sex hjólum?', // CHECK  "can you build a robot on six wheels?"
    wishSolar: 'Geturðu keyrt á sólarorku?',          // CHECK  "can you drive on solar power?" (a solar cell its only power, three squares)
    wishCarry: 'Geturðu borið keilu þrjá reiti?',      // CHECK  "can you carry a pin three squares?"
    wishDone: 'Vá! Óskin mín rættist! Takk!',         // CHECK  "wow! my wish came true! thanks!" (today's wish done; also a tap on the star after)
    fightHello: 'Vélmennið þitt berst sjálft. Horfðu á!', // CHECK  in the ring: "your robot fights by itself. Watch!"
    fightWin: 'Vá! Þú vannst!',                     // CHECK  his robot won the bout: "wow! you won!"
    fightLose: 'Flott tilraun! Prófum aftur!',      // CHECK  the other robot won: "nice try! let's try again!"
    beltWon: 'Vá! Beltið er þitt!',                 // CHECK  the winner photo: his robot won a new belt – "wow! the belt is yours!"
    almost: 'Sjáðu! Vel ýtt!',                      // CHECK  after a lost bout, the photo of his robot's best push: "look! well pushed!"
    fightWhy: 'Breyttu vélmenninu og reyndu aftur!', // CHECK  a moment after a loss: "change the robot and try again!"
    fightStuck: 'Vélmennið þitt kemst ekki úr stað.', // CHECK  his robot has no wheel with power: "your robot can't move"
    fightTip: 'Ýttu hinu vélmenninu út úr hringnum!', // CHECK  asked in the ring: "push the other robot out of the ring!"
    // his tip after a lost bout, chosen from what decided it (src/arena/tips.js TIPS; their icons are there)
    tipLow: 'Þungur og lágur – erfitt að velta!',      // CHECK  flipped: "heavy and low – hard to tip!" (a Lóð low down)
    tipArmour: 'Brynja að framan – þá rennur hann upp!', // CHECK  a flipper got under his front: "armour on the front – then it slides up!"
    tipArms: 'Armur hjálpar þér að standa upp!',       // CHECK  lay on its back with no arm: "an arm helps you stand up!"
    tipWeak: 'Of lítill kraftur! Prófaðu sterkari rafhlöðu.', // CHECK  his flipper snapped on too little power and tipped nothing: "too little power! try a stronger battery" (also said at once, D-119)
    tipWires: 'Leggðu vírana innar!',                 // CHECK  a wire popped out or a part came off: "lay the wires further in!"
    tipHeavy: 'Þungt vélmenni er erfitt að ýta!',     // CHECK  pushed out, the lighter robot: "a heavy robot is hard to push!"
    tipWheels: 'Fleiri hjól ýta fastar!',             // CHECK  its motors ran hot shoving: "more wheels push harder!"
    tipTry: 'Hvað með þetta?',                        // CHECK  three lost bouts in a row against a robot that came with something: "what about this?" (the icon is a part that does well against it)
    // Hannes's shout from the corner in the break after a lost round (src/arena/tips.js CORNER): to the robot, about the next round
    cornerFlipper: 'Passaðu þig á flipanum!',          // CHECK  flipped by the other's flipper: "watch out for the flipper!"
    cornerUp: 'Vertu á hjólunum!',                    // CHECK  tipped over: "stay on your wheels!"
    cornerSide: 'Ýttu frá hliðinni!',                 // CHECK  pushed out: "push from the side!"
    cornerCharge: 'Bakkaðu og taktu sprett!',         // CHECK  lost on points: "back off and charge!"
    cornerGo: 'Áfram! Þú getur þetta!',               // CHECK  anything else: "go on! you can do it!"
    // Hannes the ring announcer's calls (src/arena/show.js)
    annHello: 'Velkomin í hringinn!',                 // CHECK  the countdown starts: "welcome to the ring!"
    annBang: 'Búmm! Þvílíkt högg!',                   // CHECK  a big crash: "boom! what a hit!"
    annFlip: 'Þvílík velta!',                         // CHECK  a robot goes over: "what a flip!"
    annUp: 'Hann stóð upp aftur!',                    // CHECK  … and gets up by itself: "it got up again!"
    annClose: 'Úff! Rétt slapp!',                     // CHECK  hung over the edge and came back: "phew! just made it!"
    annCrane: 'Kraninn kemur til hjálpar!',           // CHECK  the referee's crane lifts a robot that can't get up: "the crane comes to help!"
    annBlue: 'Í bláa horninu…',                       // CHECK  the entrance: his robot drops into its corner: "in the blue corner…"
    annRed: 'Og í rauða horninu…',                     // CHECK  … then the other robot into its own: "and in the red corner…"
    annClinch: 'Fastir!',                             // CHECK  two robots locked together, pushing, going nowhere: "stuck!"
    annPart: 'Skilja!',                               // CHECK  the referee parts two robots that cannot get free: "separate!"
    annTeeter: 'Dettur hann út?',                     // CHECK  a robot hangs over the edge: "will it fall out?"
    annLoose: 'Boing! Hluti datt af!',                // CHECK  a piece was knocked off a robot: "boing! a part fell off!"
    annUnplug: 'Vírinn kipptist úr!',                 // CHECK  a robot's wire was knocked or pulled out: "the wire popped out!"
    annFlat: 'Pfff! Loftlaust dekk!',                 // CHECK  a tyre went flat: "pfff! a flat tyre!"
    // CHECK  the judges at the end of a round on points: why they gave it to the winner ({name}: its name in the ring)
    judgesPush: 'Dómararnir: {name} ýtti meira!',     // CHECK  "the judges: {name} pushed more!"
    judgesCtrl: 'Dómararnir: {name} velti og lyfti!', // CHECK  "the judges: {name} flipped and lifted!"
    judgesKnock: 'Dómararnir: {name} losaði hluti!',  // CHECK  "the judges: {name} knocked parts loose!"
    judgesMiddle: 'Dómararnir: {name} hélt miðjunni!', // CHECK  nothing much happened: "the judges: {name} held the middle!"
    roundWin: 'Vel gert!',                            // CHECK  his robot won a round of the fight (not the fight): "well done!"
    // CHECK  the referee's count over a robot that went down (one a second, the crane's lamps flash): "one!" … "five!"
    annCount1: 'Einn!', annCount2: 'Tveir!', annCount3: 'Þrír!', annCount4: 'Fjórir!', annCount5: 'Fimm!',
    // the letter hunt (src/ui/egg.js): a letter found, the last one, the name complete, the paint it gives; a tap on the holder; the hints
    eggFirst: 'Vá! Glóandi stafur! Fleiri eru faldir.', // CHECK  "wow! a glowing letter! more are hidden." (his first letter)
    eggFound: 'Enn einn stafur! Haltu áfram að leita!', // CHECK  "one more letter! keep looking!" (the 2nd to the 5th)
    eggLast: 'Bara einn stafur eftir!',             // CHECK  "only one letter left!" (five found)
    eggAll: 'Vá! Þú fannst alla stafina!',           // CHECK  "wow! you found all the letters!" (all six: the name unfolds on its card)
    eggPaint: 'Þú fékkst nýjan lit: Magnað gull!',   // CHECK  "you got a new colour: Magnað gull!" (the paint screen opens on it)
    eggAsk: 'Sex stafir eru faldir. Leitaðu vel!',  // CHECK  "six letters are hidden. look carefully!" (a tap on the holder, no hint yet)
    eggHintM: 'Ég sá staf glitra í hillunum…',      // CHECK  "I saw a letter glitter on the shelves…" (the bay's parts racks)
    eggHintA: 'Ég sá staf glitra bak við kassana…', // CHECK  "…behind the crates…" (the test hall's crate tower)
    eggHintG: 'Ég sá staf glitra bak við blómin…',  // CHECK  "…behind the flowers…" (the test hall's garden)
    eggHintN: 'Ég sá staf glitra í Tæknistofunni…', // CHECK  "…in the lab…"
    eggHintU: 'Ég sá staf glitra hjá málningunni…', // CHECK  "…by the paint…" (the paint screen)
    eggHintS: 'Ég sá staf glitra við bílskúrinn…',  // CHECK  "…by the garage…" (the garage shelf)
    // the lab (src/scenes/labrun.js): his program of blocks and his guess (the flag)
    labTip: 'Raðaðu kubbum og ýttu á ▶!',             // CHECK  "line up blocks and press ▶!" (the first times in the lab; points at the blocks)
    blockTip: 'Ýttu á kubbinn til að breyta!',          // CHECK  "tap the block to change it!" (the first block with a number or a line in his row; points at it; not again once he has chosen something in a chooser)
    partBlockTip: 'Ýttu á kubbinn til að velja!',       // CHECK  "tap the block to choose!" (the first arm, claw or pen block in his row: up or down, open or close; points at it)
    labEmpty: 'Dragðu fyrst kubb í röðina!',          // CHECK  "first drag a block into the row!" (▶ with an empty row)
    labStepTip: 'Nýr takki! Eitt skref í einu.',      // CHECK  "a new button! one step at a time" (the step button, once chapter 2 is won; points at it)
    labPick: 'Hvar stoppar hann? Pikkaðu á reit!',    // CHECK  "where will it stop? tap a square!" (he tapped the flag)
    labFull: 'Heilinn man ekki meira!',              // CHECK  "the brain can't remember more!" (his row is as long as the brain's memory; with the brain icon, no number)
    labMemory: 'Ég man bara {n}!',                   // CHECK  "I only remember 12!" (▶ with a row longer than the brain's memory – {n} = its number; every time, D-119)
    labGuessTip: 'Spáðu fyrst! Hvar stoppar hann?',   // CHECK  "guess first! where will it stop?" (a run ended without a flag; points at the flag)
    labRight: 'Beint á fánann! Vel spáð!',            // CHECK  "right on the flag! well guessed!"
    labSlid: 'Rétt spáð! En hann rann til.',          // CHECK  "right guess! but it slid" (the plan ends on his flag, the robot slid off it)
    labNear: 'Munaði bara einum reit!',               // CHECK  "only one square off!"
    labMiss: 'Hann stoppaði hér. Prófaðu aftur!',     // CHECK  "it stopped here. try again!" (points at the robot)
    labWall: 'Úps! Hann keyrði á vegginn.',           // CHECK  "oops! it drove into the wall" (the program leads off the grid)
    labDrift: 'Hann rann aðeins til!',                // CHECK  "it slid a little!" (it stopped off its planned square)
    // his programs' shelf in the lab (src/ui/shelf.js)
    labSaved: 'Vistað! Öll vélmennin geta keyrt það.', // CHECK  "saved! every robot can run it" (Vista: his row is on a new card)
    labHad: 'Þetta forrit er þegar vistað!',          // CHECK  "this program is saved already!" (Vista on a row a card holds: that card shines)
    labLoaded: 'Ýttu á ▶ og sjáðu!',                  // CHECK  "press ▶ and see!" (he tapped a card: it is his row now; points at ▶)
    labShelfFull: 'Hillan er full! Hentu einu fyrst.', // CHECK  "the shelf is full! throw one away first" (12 programs)
    theatreTip: 'Vélmennin þín leika á sviðinu!',     // CHECK  "your robots perform on the stage!" (Hannes asked, in the theatre)
    theatreHandOver: 'Nú semur þú sýninguna!',          // CHECK  "now you compose the show!" (Hannes, after the first show – Hannes's duet; he points at the back button)
    // the theatre's guard brought a robot back to its mark (src/sim/show.js): what Hannes says it did
    theatreCorner: 'Þú forritaðir hann út í horn!',   // CHECK  "you programmed it into a corner!"
    theatreWall: 'Hann rakst á vegginn!',             // CHECK  "it ran into the wall!"
    theatreOff: 'Hann fór út af sviðinu!',            // CHECK  "it went off the stage!"
    theatreTipped: 'Hann valt um koll!',              // CHECK  "it tipped over!"
    theatreStuck: 'Hann komst ekki lengra!',          // CHECK  "it couldn't get further!"
  },

  // the places' names, shown while the screen wipes from one to the other
  placeNames: { shop: 'Vélaverkstæðið', hall: 'Prófunarsalurinn', lab: 'Tæknistofan', theatre: 'Leikhúsið', ring: 'Hringurinn' },   // CHECK  (ring: "the ring")
  waking: 'Augnablik…',                             // CHECK  "one moment…" (on the wipe while the 3D is built again, e.g. after the iPad woke)

  // the workshop's button to the test hall, and the drive buttons there (labels for screen readers, short captions)
  test: 'Prófa',                                    // CHECK
  zoomIn: 'Nær',                                    // CHECK  the magnifier button (for screen readers): "nearer"
  zoomOut: 'Fjær',                                  // CHECK  the same button when a tap backs away: "further away"
  // the letter hunt (src/ui/egg.js): the holder of the letters he found, the name they spell and its words, the card
  egg: {
    holder: 'Stafirnir mínir',                      // CHECK  "my letters" (the holder's name for a screen reader; a tap on it asks Hannes)
    letter: 'Glóandi stafur',                       // CHECK  "a glowing letter" (a hidden letter's name for a screen reader)
    name: 'M.A.G.N.U.S.',
    words: ['Magnaður', 'Alveg', 'Geggjaður', 'Nýsköpunar', 'Uppfinninga', 'Snillingur'], // CHECK  the owner's choice (IDEAS "M.A.G.N.U.S.")
    made: 'bjó til þennan leik handa þér!',         // CHECK  "made this game for you!" (on the card, under the name's words: they read as one sentence)
    paint: 'Nýr litur: Magnað gull',                // CHECK  "new colour: Magnað gull" (beside the paint on the card)
    thanks: 'Takk!',                                // CHECK  "thanks!" (closes the card)
  },
  wish: 'Ósk',                                      // CHECK  the star button by the magnifier: "wish" (Hannes says his wish of the day again)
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
    programs: 'Forrit',                             // CHECK  "programs": the hall's button that opens his program cards (▶ runs one there)
    back: 'Verkstæði',                              // CHECK  back to the workshop
    reset: 'Aftur á byrjunarreit',                  // CHECK  the robot back on its wheels on the start pad
    squares: ['reitur', 'reitir'],                  // CHECK  squares driven: 1, 21, 31 … reitur / 0, 2, 3 … reitir
    plug: 'Rafmagnssnúra',                          // CHECK  a power plug on the robot (tap: unplug / plug in)
    tidy: 'Raða aftur',                             // CHECK  every toy in the test hall back in its place
    gravity: 'Þyngdarafl',                          // CHECK  the gravity switch (for screen readers)
    servo: 'Servó',                                 // CHECK  the servo picker and its buttons: "Servó 1", "Servó 2" (screen readers)
    power: 'Rafmagn',                               // CHECK  the power meters in the hall (screen readers)
    boost: 'Loftþota',                              // CHECK  the boost button (for screen readers): the boosters blow while it is held
    horn: 'Flauta',                                 // CHECK  the horn button (for screen readers): a tap honks the robot's horn
    throw: 'Kasta',                                 // CHECK  "throw": the throw button (for screen readers): a press throws with the Kastari
    pen: 'Penni',                                   // CHECK  "pen": the pen button (for screen readers): a tap puts the pen down or lifts it
    toolbox: 'Verkfærakassinn',                     // CHECK  "the toolbox": the one button in the test hall that holds the ones he uses now and then (a tap opens them along the edge)
    tape: 'Málband',                                // CHECK  the tape's button (once its lesson is done): every drive is measured
    clock: 'Skeiðklukka',                           // CHECK  the stopwatch's button (once its lesson is done): drives to the finish line are timed
    seconds: ['sekúnda', 'sekúndur'],               // CHECK  the stopwatch's whole seconds: 1, 21 … sekúnda / 0, 2, 3 … sekúndur
    table: 'Hallandi borð',                         // CHECK  "a tilting table": the tilt table's button (once its lesson is done) – the robot stands on it, tilted until it tips
    tilt: 'Halla borðinu',                          // CHECK  "tilt the table": the hold button (for screen readers) – held, the table's far edge rises
    notches: ['hak', 'hök'],                        // CHECK  the tilt meter's notches (5° each): 1, 21 … hak / 0, 2, 3 … hök
    pace: 'Hraði',                                  // CHECK  "speed": the drive speed switch (for screen readers)
    ghost: 'Fyrsta',                                // CHECK  "the first": the tag over the ghost of a lesson's first run, beside the new one
    slow: 'Hægt',                                   // CHECK  "slowly": the switch's snail – the drive buttons go at half speed
    fast: 'Hratt',                                  // CHECK  "fast": the switch's hare – the drive buttons go at full speed
    tower: 'Fallturn',                              // CHECK  "drop tower": its button (once its lesson is done) – a heavy and a light ball, lifted and let go
    drop: 'Sleppa kúlunum',                         // CHECK  "drop the balls": the drop tower's button (for screen readers) – a press lifts them and lets go
    fall: 'Fall',                                   // CHECK  "fall": the drop tower's chip (for screen readers) – how long the balls fell on each world
    scale: 'Vog',                                   // CHECK  "scale": its button (once its lesson is done) – the robot stands on it and is weighed
    weight: 'Þyngd',                                // CHECK  "weight": the scale's chip (for screen readers) – what it reads
    jump: 'Stökkmæling',                            // CHECK  "jump measuring": its button (once its lesson is done) – every jump off the jump ramp is measured with the tape
    hill: 'Brekkumerki',                            // CHECK  "hill marks": its button (once its lesson is done) – three marks up the hill's back slope, the tape measures how far a robot rolls
    mark: 'Merki',                                  // CHECK  "mark": a tap on a mark sets the robot on it (for screen readers)
    letgo: 'Sleppa',                                // CHECK  "let go": the button that lets the robot go from the mark (for screen readers)
    supports: 'Stoðir burt!',                       // CHECK  "supports away!": the seesaw lesson's big button (src/ui/seesaw.js) – the blocks under the beam go and it is free to turn
    seatAdd: 'Settu kassa á sætið',                 // CHECK  "put a crate on the seat" (a seat's tile, for screen readers)
    seatTake: 'Taktu kassa af sætinu',              // CHECK  "take a crate off the seat" (a seat's crates, for screen readers)
  },
  // Brautasmiðja: he arranges the test hall himself (src/ui/arrange.js) – its button in the hall, and its own buttons
  arrange: {
    open: 'Brautasmiðja',                           // CHECK  "course workshop": the hall button that lets him move, turn and take away the hall's things (screen readers)
    done: 'Búið',                                   // CHECK  "done": back to driving, in his own hall
    home: 'Raða aftur',                             // CHECK  "arrange again": the hall back the way it was built
    turn: 'Snúa',                                   // CHECK  "turn": a quarter turn for the thing he picked (screen readers)
    bin: 'Taka burt',                               // CHECK  "take away": the bin – the thing he picked or drags leaves the hall (screen readers)
    // the tray of things he can add (screen readers): a crate, a pin, a ball, a cone, a ramp, a low wall, a bin and a ring (balls thrown into them count)
    add: { crate: 'Kassi', pin: 'Keila', ball: 'Bolti', cone: 'Umferðarkeila', ramp: 'Skábraut', wall: 'Veggur', bin: 'Karfa', ring: 'Hringur' }, // CHECK
    // his three courses (screen readers)
    courses: ['Braut 1', 'Braut 2', 'Braut 3'],     // CHECK  "course 1, 2, 3"
  },
  // the ring (src/scenes/fight.js, src/ui/fight.js): the workshop's button to it, the name plates, the big words
  fight: {
    open: 'Bardagi',                                // CHECK  the workshop's button to the ring: "fight"
    foes: { kubbur: 'Kubbur', krabbi: 'Krabbi', flippi: 'Flippi' }, // CHECK  the other robots' names ("Kubbur": a little block, "Krabbi": a crab, "Flippi": a flipper)
    // CHECK  Hannes at its entrance, when the other robot has brought something against what he built (src/arena/answers.js ADDS); {foe} = its name
    brought: { brynja: '{foe} kom með brynju!', lod: '{foe} kom með lóð!', pack: '{foe} kom með stærri rafhlöðu!' },
    // CHECK  what each robot's fight brain is doing (src/arena/tactics.js and the reflexes in src/arena/brain.js): for a name bubble over it
    tactics: {
      centre: 'Miðjan', push: 'Ýta', flank: 'Hringsóla', bait: 'Nautabaninn', guard: 'Verja', grab: 'Grípa og draga',
      flip: 'Velta', spin: 'Snúðshögg', throw: 'Kast', dash: 'Loftskellur', bonk: 'Hamarshögg',
      edge: 'Brúnarvörn', right: 'Rétta sig', wriggle: 'Losna', rest: 'Hvíla', dizzy: 'Smá svimi', unstick: 'Losna', break: 'Aftur á bak', show: 'Sýna sig', hunt: 'Víraveiðar',
    },
    // CHECK  what happened to a robot in the fight (src/arena/effects.js EFFECTS): "a part came loose", "a wire popped out",
    // "a little dizzy", "too hot", "wheels in the air", "upside down", "grabbed"
    fx: { loose: 'Hluti losnaði!', unplug: 'Vír kipptist úr!', dizzy: 'Smá svimi!', hot: 'Of heitt!', lifted: 'Hjól á lofti!', flipped: 'Á hvolfi!', grabbed: 'Gripinn!', flat: 'Loftlaust dekk!' },
    go: 'Af stað!',                                 // CHECK  after 3, 2, 1: "go!"
    won: 'Sigur!',                                  // CHECK  his robot won: "victory!"
    lost: 'Næstum!',                                // CHECK  the other robot won: "almost!"
    how: { out: 'Út úr hringnum!', ko: 'Á hvolfi!', points: 'Á stigum!' }, // CHECK  how it was decided: "out of the ring!", "upside down!", "on points!"
    again: 'Aftur!',                                // CHECK  another bout: "again!"
    round: ['', 'Lota 1!', 'Lota 2!', 'Lota 3!'],     // CHECK  the big words before each round of a fight (index = the round): "round 1!" …
    rounds: 'Lotur',                                // CHECK  the three round lights at the top (for screen readers): "rounds"
    rest: 'Hlé',                                    // CHECK  the short break between two rounds (for screen readers): "break"
    wins: 'Sigrar',                                 // CHECK  his wins in the ring so far (the count by his name plate; screen readers)
    // CHECK  ring titles (D-148): each robot of his gets one at its entrance, picked by its id (src/arena/titles.js) –
    // "the steel fist", "the thunder wheel", "the screw king", "the gear troll", "the stainless giant", "the wheel hero",
    // "the iron tough guy", "the lightning", "the machine lion", "the power cat", "the great spark", "the strong teddy"
    titles: ['Stálhnefinn', 'Þrumuhjólið', 'Skrúfukóngurinn', 'Gírtröllið', 'Ryðfríi risinn', 'Hjólahetjan',
      'Járnjaxlinn', 'Eldingin', 'Vélaljónið', 'Kraftakötturinn', 'Neistinn mikli', 'Bangsinn sterki'],
    foeTitles: { kubbur: 'Kassinn ógurlegi', krabbi: 'Klípumeistarinn', flippi: 'Veltikóngurinn' }, // CHECK  "the terrible box", "the pinch master", "the flip king"
    // CHECK  little bubbles over a robot in the ring: a taunt, a near ring-out, its victory cheer, its bow after losing
    bubbles: { taunt: 'Haha!', close: 'Úff!', cheer: 'Jei!', bow: 'Takk!', feint: 'Hehe!', comeon: 'Komdu!', pop: 'Náði!', ouch: 'Æ!', crowd: 'Sjáið mig!', angry: 'Grrr!', fired: 'Nú skal ég!', stare: 'Jæja…' },   // (feint: it backs off, then charges and swerves; comeon: "come on!" – its rock before a charge; pop: "got it!" – it pulled out a plug; ouch: it lost something; crowd: "look at me!" – it plays to the fans; angry: it charges back; fired: "now I'll show you!" – it lost the round before; stare: "well then…" – the stare-down)
    pick: 'Veldu andstæðing',                       // CHECK  the row of opponents after a bout (for screen readers): "pick an opponent"
    judges: 'Dómarar',                              // CHECK  the three robot judges raising their paddles (for screen readers): "judges"
    replay: 'Sjáðu aftur!',                         // CHECK  the best moment again in slow motion: on its frame, "see it again!"
    skip: 'Áfram',                                  // CHECK  a tap anywhere goes on past the replay or the photo (for screen readers): "onwards"
    belt: 'Meistarabelti!',                         // CHECK  the winner photo with a new belt (D-148): "champion's belt!"
    belts: 'Belti',                                 // CHECK  a robot's belts by its name on the garage shelf (for screen readers): "belts"
  },
  // the garden's button in the test hall and its card (src/ui/garden.js)
  garden: {
    open: 'Garðurinn',                              // CHECK  the garden button (for screen readers): opens the card
    title: 'Garðsláttur',                           // CHECK  "garden mowing": the card's title
    stars: ['Slá smá gras', 'Slá allt grasið', 'Ekkert blóm meiðist'], // CHECK  the three stars: "mow some grass", "mow all the grass", "no flower gets hurt"
    go: 'Byrja',                                    // CHECK  "start": the robot goes to the garden
    again: 'Byrja aftur',                           // CHECK  "start again": the grass grows back, the robot goes to the garden
    close: 'Loka',                                  // CHECK  "close" (for screen readers)
    ouch: 'Æ!',                                     // CHECK  the bubble over a flower the blade went over
  },
  // the lab (src/ui/lab.js): the workshop's button into it, and its blocks (labels for screen readers)
  lab: {
    open: 'Forrita',                                // CHECK  "program": the workshop's button into the lab
    box: 'Kubbar',                                  // CHECK  "blocks": the box of blocks on the left
    row: 'Forritið',                                // CHECK  "the program": his row of blocks
    map: 'Allt forritið',                           // CHECK  "the whole program": the slim bar over the row (a tap or a drag scrolls the row there)
    blocks: { forward: 'Áfram', left: 'Snúa til vinstri', right: 'Snúa til hægri', say: 'Segja', wait: 'Bíða', repeat: 'Aftur', arm: 'Armur', claw: 'Kló', pen: 'Penni' }, // CHECK  the blocks ("Aftur": again – does the blocks inside it 2–9 times)
    arms: { up: 'Armur upp', middle: 'Armur fram', floor: 'Armur niður' }, // CHECK  the arm block's three places (its chooser): up, straight forward, down to the floor
    claws: { open: 'Opna kló', close: 'Loka kló' },  // CHECK  the claw block's two ways (its chooser)
    pens: { down: 'Penni niður', up: 'Penni upp' },  // CHECK  the pen block's two ways (its chooser): the pen draws, or it is lifted
    run: 'Keyra',                                   // CHECK  "run" (▶)
    stop: 'Stoppa',                                 // CHECK  "stop" (■, while it runs)
    step: 'Eitt skref',                             // CHECK  "one step": the step button beside ▶ (one block per tap)
    home: 'Aftur á byrjunarreit',                   // CHECK  the robot back on the start square
    clear: 'Hreinsa',                               // CHECK  "clear": empties his row at once (the ↶ after it brings it back)
    programs: 'Forritin mín',                       // CHECK  "my programs": his shelf of programs, and its button
    save: 'Vista',                                  // CHECK  "save": the shelf's first card puts his row on a card
    binTip: 'Pikkaðu á forrit til að sækja það.',    // CHECK  "tap a program to fetch it back" (the shelf's bin)
    flag: 'Spá',                                    // CHECK  "guess": the flag
    bin: 'Henda',                                   // CHECK  "throw away": the bin in a block's chooser
    // the say block's ready lines (their pictures: EMOJI in src/logic/program.js)
    say: { hi: 'Halló!', wow: 'Vá!', yay: 'Jibbí!', fun: 'Gaman!', haha: 'Haha!', beep: 'Ég er vélmenni!' }, // CHECK
  },
  // the robot theatre (src/ui/theatre.js): its button in the lab, and its own buttons
  theatre: {
    open: 'Leikhús',                                // CHECK  "theatre": the lab's button onto the stage (for screen readers)
    back: 'Til baka',                               // CHECK  "back": to the lab
    again: 'Aftur',                                 // CHECK  "again": play the show again (for screen readers)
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
    'magnad-gold': 'Magnað gull',                   // CHECK  the letter hunt's paint: shimmering gold with stripes in the six letters' colours
    'blueprint-gold': 'Teikningagull',              // CHECK  chapter 10's paint ("blueprint gold"): gold with a fine glowing grid like an engineer's drawing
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
  // the tray's tabs, by job (and the heading over its parts); TABS in src/parts/registry.js
  tabs: {
    brain: 'Heili',                                 // CHECK
    power: 'Rafmagn',                               // CHECK  batteries and other power sources
    chassis: 'Botnar',                              // CHECK  the bases: cars, plates, boxes
    mover: 'Hjól',                                  // CHECK  "wheels": wheels and casters – what drives the robot
    arm: 'Armar',                                   // CHECK  "arms": servos, the turntable and arms – what lifts and turns
    tool: 'Verkfæri',                               // CHECK  "tools": claws, gripper, scoop … – what goes on an arm's end
    sensor: 'Skynjarar',                            // CHECK
    look: 'Skraut',                                 // CHECK  lights, horns, flags …
  },
  // the round menu round a part he tapped on the robot
  partMenu: { turn: 'Snúa', mirror: 'Spegla', remove: 'Taka af', info: 'Upplýsingar', gear: 'Gír' }, // CHECK  (Gír = "gear": the button on a wheel that picks Hratt, Sterkt or none)
  // the info card of a part
  partInfo: {
    needs: 'Notar rafmagn',                         // CHECK  "uses power" (followed by its ⚡ level)
    gives: 'Gefur rafmagn',                         // CHECK  "gives power" (a power source)
    none: 'Notar ekki rafmagn',                     // CHECK  "uses no power"
    weight: 'Þyngd',                                // CHECK  "weight" (the weight button's and the card's weights, read aloud by a screen reader)
  },
  // what each part is for, in at most 7 words (the info card, and Hannes when he is asked about a chosen part);
  // every part has its own line (a unit test checks)
  partDoes: {
    'chassis-car3': 'Keyrir um á þremur hjólum.',   // CHECK  "drives about on three wheels"
    'chassis-car4': 'Sterkur bíll á fjórum hjólum.', // CHECK  "a strong car on four wheels"
    'chassis-draw': 'Penninn í miðjunni teiknar beint.', // CHECK  "the pen in the middle draws true" (the drawing cart: a Pennaarmur in its well draws right between its wheels; chapter 4's)
    'chassis-plate': 'Flöt plata sem ber marga hluti.', // CHECK  "a flat plate that carries many parts"
    'chassis-box': 'Hár kassi – byggðu upp á við.', // CHECK  "a tall box – build upwards"
    brain: 'Hugsar og stjórnar vélmenninu.',        // CHECK  "thinks and runs the robot"
    'brain-super': 'Stærri heili – stjórnar fleiri mótorum.', // CHECK  "a bigger brain – runs more motors" (Ofurheili, gift 20 Dec)
    'power-aa': 'Gefur hinum hlutunum rafmagn.',    // CHECK  "gives the other parts power"
    'power-pack': 'Stór rafhlaða. Endist lengi.',   // CHECK  "a big battery. Lasts long."
    'power-lightning': 'Mjög sterkt rafmagn. Tæmist fljótt.',   // CHECK  "very strong power. Empties quickly."
    'power-burst': 'Gefur mikið í einu, stutta stund.',   // CHECK  "gives a lot at once, for a short while"
    'power-solar': 'Býr til rafmagn úr ljósi.',     // CHECK  "makes power out of light"
    'servo-disk': 'Lyftir armi upp og niður.',      // CHECK  "lifts an arm up and down"
    'servo-strong': 'Tvöfalt sterkara servó. Vill Hleðslupakka.', // CHECK  "a twice as strong servo. Wants the power pack." (gift part, ⚡2)
    turntable: 'Snýst í hring eins og hringekja.',  // CHECK  "turns round like a carousel"
    'mover-wheel': 'Hjól með mótor – keyrir vélmennið.', // CHECK  "a wheel with a motor – drives the robot"
    'mover-wheel-big': 'Stórt hjól – kemst yfir hluti.', // CHECK  "a big wheel – gets over things"
    'mover-caster': 'Rúllar með – enginn mótor.',   // CHECK  "rolls along – no motor"
    'mover-wheel-free': 'Hjól án mótors – rúllar frjálst.', // CHECK  "a wheel without a motor – rolls freely" (a cart's wheel)
    'mover-feet': 'Ferkantaðir fætur – renna eins og sleði.', // CHECK  "square feet – they glide like a sledge" (gift part)
    'arm-short': 'Stuttur og sterkur – lyftir þungu.', // CHECK  "short and strong – lifts heavy things"
    'arm-long': 'Nær langt – en lyftir minna.',     // CHECK  "reaches far – but lifts less"
    'arm-tentacle': 'Beygist og sveiflast eins og kolkrabbi.', // CHECK  "bends and swings like an octopus" (gift part)
    claw: 'Grípur og heldur á hlutum.',             // CHECK  "grabs and holds things"
    gripper: 'Breiður gripur – grípur kassa.',      // CHECK  "a wide grip – grabs crates"
    scoop: 'Mokar upp boltum og dóti.',             // CHECK  "scoops up balls and stuff"
    flipper: 'Slær hlutum upp í loftið.',           // CHECK  "flips things up into the air"
    spinner: 'Snýst hratt og slær frá sér.',        // CHECK  "spins fast and hits out"
    mower: 'Slær gras – passaðu blómin!',           // CHECK  "mows grass – mind the flowers!"
    thrower: 'Kastar bolta langt – í mark!',        // CHECK  "throws a ball far – at the target!" (chapter 6's reward)
    'pen-arm': 'Teiknar línu þar sem vélmennið keyrir.', // CHECK  "draws a line where the robot drives" (chapter 4's reward)
    ballast: 'Þungt lóð – breytir jafnvægi vélmennisins.', // CHECK  "a heavy weight – changes the robot's balance"
    'armour-wedge': 'Hallandi brynja – hlutir renna upp eftir henni.', // CHECK  "sloping armour – things slide up along it"
    'lifter-fork': 'Lyftir kössum og staflar þeim.', // CHECK  "lifts crates and stacks them" (chapter 5's reward)
    'mover-wheel-monster': 'Risahjól – klifrar yfir hindranir.', // CHECK  "a giant wheel – climbs over obstacles" (gift part)
    booster: 'Blæs lofti og ýtir vélmenninu áfram.', // CHECK  "blows air and pushes the robot forward" (gift part)
    'light-bar': 'Ljós sem hlaupa eftir borðanum.',     // CHECK  "lights that run along the bar"
    bubbles: 'Blæs sápukúlum út í loftið.',         // CHECK  "blows soap bubbles into the air" (gift part)
    light: 'Lýsir í lit vélmennisins.',             // CHECK  "shines in the robot's colour"
    horn: 'Flautar hátt – bíbb, bíbb!',             // CHECK  "honks loudly – beep, beep!"
    antenna: 'Sveiflast þegar vélmennið keyrir.',   // CHECK  "sways when the robot drives"
    flag: 'Blaktir í litum vélmennisins.',          // CHECK  "flutters in the robot's colours"
    'eye-screen': 'Augu sem blikka og horfa í kring.', // CHECK  "eyes that blink and look around"
    'shoulder-spikes': 'Kringlóttir gaddar – flottir á öxlunum.', // CHECK  "round spikes – cool on the shoulders" (gift part)
    'plate-riveted': 'Brynja með hnoðum – ver vélmennið.', // CHECK  "armour with rivets – protects the robot" (gift part)
    cape: 'Löng skikkja sem flaksast þegar ekið er.', // CHECK  "a long cape that flaps when you drive"
    'cape-short': 'Stutt skikkja með háum kraga.',   // CHECK  "a short cape with a tall collar"
    'mask-band': 'Gríma fyrir augun – með borðum.',   // CHECK  "a mask for the eyes – with ribbons"
    'mask-hood': 'Gríma glímukappa – með tannhjóli.', // CHECK  "a wrestler's mask – with a cog"
    'mask-visor': 'Svört gleraugu kappakstursmanns.', // CHECK  "a racer's black goggles"
  },
  // how to use a part where that is easy to get wrong, in at most 7 words (the info card's second line; Hannes says it
  // when asked about the part)
  partHow: {
    'servo-disk': 'Settu arm á hringinn með örvunum!', // CHECK  "put an arm on the ring with the arrows!" (the horn's ring wears curved arrows)
    'servo-strong': 'Tengdu það við Hleðslupakka – ⚡2!', // CHECK  "wire it to the power pack – ⚡2!" (on the battery box, ⚡1, it runs weak)
    turntable: 'Viltu lyfta armi? Notaðu Servó.',   // CHECK  "want to lift an arm? use the Servo"
    gripper: 'Nær hann ekki taki? Snúðu honum!',    // CHECK  "can't it get a hold? turn it!" (on an arm its jaws must close across the swing to clamp a crate)
    booster: 'Settu hana aftan á – stúturinn aftur!', // CHECK  "put it on the back – the nozzle backwards!" (it pushes away from where its nozzle points)
    'arm-tentacle': 'Settu hann á servó – þá sveiflast hann!', // CHECK  "put it on a servo – then it swings!" (it has no motor of its own)
    'armour-wedge': 'Settu hana framan á bílinn!',     // CHECK  "put it on the car's front!" (made for the 3-wheeler's front: elsewhere it may hang or prop the nose up)
    'lifter-fork': 'Á armi? Snúðu honum, þá hangir hann!', // CHECK  "on an arm? turn it, then it hangs!" (on an arm's end it must be turned a quarter, as the claw is)
    'chassis-draw': 'Settu Pennaarm í gatið í miðjunni!', // CHECK  "put a pen arm in the hole in the middle!" (its socket in the well: there the pen draws exactly where the cart turns)
    'pen-arm': 'Á hlið? Snúðu honum – þá teiknar hann!', // CHECK  "on a side? turn it – then it draws!" (on a side socket it must be turned a quarter so the pen hangs down)
  },

  // the garage (Bílskúr): a hologram shelf with his robots (src/ui/garage.js)
  garage: {
    open: 'Bílskúr',                                // CHECK  the button that opens it ("Búið" while it is open)
    onPad: 'Á pallinum',                            // CHECK  "on the pad": over the name of the robot on the assembly pad
    rename: 'Breyta nafni',                         // CHECK  the name field (for screen readers)
    unnamed: 'Vélmenni',                            // CHECK  "robot": a robot without a name (and a new robot's name, with a number)
    newRobot: 'Nýtt',                               // CHECK  the card that makes a new robot
    copy: 'Afrita',                                 // CHECK  copy the robot on the pad
    share: 'Deila',                                 // CHECK  share the robot on the pad (its code)
    remove: 'Henda',                                // CHECK  throw the robot on the pad into the bin
    nameMachine: 'Nafnavél',                        // CHECK  "name machine": spins a fun name
    bin: 'Ruslið',                                  // CHECK  the recycle bin (the last 5 robots thrown away)
    binEmpty: 'Ruslið er tómt.',                    // CHECK  "the bin is empty"
    binTip: 'Pikkaðu á vélmenni til að sækja það.', // CHECK  "tap a robot to fetch it back"
    pickBase: 'Veldu botn',                         // CHECK  "choose a base" (the heading over the bases)
    fromCode: 'Úr kóða',                            // CHECK  "from a code": a robot someone shared
    code: 'Vélmennakóði',                           // CHECK  "robot code" (the heading over a share code)
    copyCode: 'Afrita kóða',                        // CHECK  copy the code to the clipboard
    send: 'Senda',                                  // CHECK  send it (the iPad's own share sheet)
    pasteTitle: 'Sækja vélmenni',                   // CHECK  "fetch a robot" (the heading over the code field)
    pasteHint: 'Límdu kóðann hér',                  // CHECK  "paste the code here" (the empty code field)
    paste: 'Líma',                                  // CHECK  "paste" (from the clipboard)
    fetch: 'Sækja',                                 // CHECK  "fetch": make the robot from the code
    back: 'Til baka',                               // CHECK  back to the shelf (for screen readers)
    part: 'hlutur',                                 // CHECK  1 hlutur (also 21, 31 …)
    parts: 'hlutir',                                // CHECK  2, 3 … hlutir (the parts on a card)
    mood: 'Veldu skap',                             // CHECK  "pick a mood": the heading over the four faces (D-149)
  },
  // a robot's personality (src/parts/personality.js, D-149): its name under its face, and its ring title's flavour
  personalities: {
    names: {
      cheerful: 'Kátur',                            // CHECK  cheerful
      shy: 'Feiminn',                               // CHECK  shy
      showoff: 'Montinn',                           // CHECK  the show-off
      sleepy: 'Syfjaður',                           // CHECK  sleepy
    },
    titles: {
      cheerful: 'hinn Glaði',                       // CHECK  "the Happy one" (in the ring after a robot's name: "Kubbur hinn Stórkostlegi")
      shy: 'hinn Hógværi',                          // CHECK  "the Modest one"
      showoff: 'hinn Stórkostlegi',                 // CHECK  "the Magnificent"
      sleepy: 'hinn Svefnþungi',                    // CHECK  "the Heavy-sleeper"
    },
  },
  // the name machine's two wheels: the first part and the second part of a name ('Bolta' + 'Bjartur' → 'Bolta-Bjartur')
  nameFirst: [                                      // CHECK  robot words, written to go in front of a name
    'Bolta', 'Skrúfu', 'Neista', 'Ljósa', 'Stál', 'Króm', 'Tölvu', 'Vél', 'Hjóla', 'Gír',
    'Segul', 'Túrbó', 'Leiftur', 'Þrumu', 'Kubba', 'Píp', 'Stjörnu', 'Geisla', 'Mótor', 'Gorma',
  ],
  nameSecond: [                                     // CHECK  short Icelandic first names and nicknames
    'Bjartur', 'Sóley', 'Stína', 'Kalli', 'Palli', 'Gunna', 'Siggi', 'Lilja', 'Valdi', 'Dísa',
    'Jói', 'Bína', 'Tóti', 'Rúna', 'Dóri', 'Lóa', 'Nonni', 'Fía', 'Tobbi', 'Skotta',
  ],

  // the delivery crate and its gifts (src/rewards/gifts.js): what the card says for each gift, at most 7 words
  crate: 'Sending',                                 // CHECK  the crate's number badge (for screen readers): "delivery"
  giftTry: 'Prófa núna',                            // CHECK  "try it now": fits the new part on his robot (or opens the build tray on it), or opens the paint panel on the new paint
  giftOk: 'Flott!',                                 // CHECK  closes the card: "cool!"
  gifts: {
    'gift-chrome': 'Króm! Það speglar allt.',                       // CHECK  "chrome! it mirrors everything"
    'gift-stardust': 'Stjörnuryk! Málning sem glitrar.',            // CHECK  "stardust! paint that glitters"
    'gift-checker': 'Kraftservó og Hleðslupakki! Og köflóttar rendur.', // CHECK  "a strong servo and a power pack! and chequered stripes" (the strong servo, the pack it brings, the checker stripes)
    'gift-eyes': 'Ný ljós! Fjórir litir á augun.',                  // CHECK  "new lights! four colours for the eyes"
    'gift-cobalt': 'Kóbalt! Blár og glansandi málmur.',             // CHECK  "cobalt! a blue and shiny metal"
    'gift-opal': 'Ópall! Hann skiptir um lit.',                     // CHECK  "opal! it changes colour"
    'gift-zigzag': 'Eldingar! Sikksakkrendur.',                     // CHECK  "lightning! zigzag stripes"
    'gift-lava': 'Tröllahjól og Hleðslupakki! Og glóandi hraun.', // CHECK  "troll wheels and a power pack! and glowing lava" (the monster wheels, the pack it brings, the lava coat)
    'gift-rose-gold': 'Ofurheili! Og rósagull.',                    // CHECK  "super brain! and rose gold"
    'gift-plasma': 'Loftþota! Og plasma sem iðar.',                 // CHECK  "an air jet! and plasma that swirls" (the booster + the plasma coat)
    'gift-ice': 'Ljósaborði! Og glitrandi ís.',                     // CHECK  "a light bar! and glittering ice" (the light bar + the ice coat)
    'gift-rainbow': 'Sápukúlublásari! Og regnbogamálmur.',          // CHECK  "a bubble blower! and rainbow metal" (the bubble blower + the rainbow metal)
    'gift-aurora': 'Norðurljós! Þau dansa á vélmenninu.',           // CHECK  "northern lights! they dance on the robot"
    'gift-gold-set': 'Gullsettið! Gull, sólsteinn og gullið ljós.', // CHECK  the special one: "the gold set! gold, sunstone and a golden light"
    'gift-octopus': 'Kolkrabbinn! Sérstakt vélmenni – bara handa þér.', // CHECK  the last one: "the Octopus! a special robot – just for you" (a whole robot + its four new parts)
  },
  // the names the ready robots get when a gift brings them into his garage (src/parts/ready.js); he can rename them
  readyRobots: {
    octopus: 'Kolkrabbinn',                         // CHECK  "the Octopus": green, with tentacle arms and shoulder spikes
  },

  // the course (Námsleið, src/learn/): the course map, the lesson bar, the guess card, the Hvers vegna card – and each
  // lesson's lines by its id (src/learn/lessons/). Hannes says hook, steps, hints, tipped and done: ≤ 7 words each
  lessons: {
    map: 'Námskort',                                // CHECK  the workshop button that opens the course map
    mapTitle: 'Námskortið',                         // CHECK  "the course map"
    chapters: {
      smidjan: { name: 'Smiðjan', intro: 'Smiðir byrja á verkstæðinu!' }, // CHECK  "the workshop" · "builders start in the workshop!"
      stofan: { name: 'Rannsóknastofan', intro: 'Vísindafólk mælir allt!' }, // CHECK  "the lab" · "scientists measure everything!"
      keiluhollin: { name: 'Keiluhöllin', intro: 'Fellum keilur og kubba!' }, // CHECK  "the bowling alley" · "let's knock down pins and blocks!"
      forritin: { name: 'Fyrstu forritin', intro: 'Vélmenni gera nákvæmlega það sem stendur!', card: 'Nýi takkinn er þinn – prófaðu hann í Forrita!' }, // CHECK  "first programs" · "robots do exactly what is written!" · the chapter's card after its Lokaverk (beside the step button's icon): "the new button is yours – try it in Forrita!"
      endurtekning: { name: 'Endurtekning', intro: 'Gerum það sama aftur og aftur!', card: 'Teiknivagninn og Pennaarmurinn eru þínir!' }, // CHECK  "repetition (loops)" · "let's do the same again and again!" · the chapter's card after its Lokaverk: "the drawing cart and the pen arm are yours!" (they came into his tray with the chapter's first lesson)
      grunnur: { name: 'Sterkur grunnur', intro: 'Af hverju velta vélmenni?', card: 'Hallandi borðið er þitt – prófaðu öll vélmennin!' }, // CHECK  "a strong base" · "why do robots tip over?" · the chapter's card after its Lokaverk: "the tilting table is yours – try every robot!"
      kraninn: { name: 'Kraninn', intro: 'Lyftum og stöflum kössum!', card: 'Lyftigaffallinn er þinn – staflaðu kössum!' }, // CHECK  "the crane" · "let's lift and stack crates!" · the chapter's card after its Lokaverk: "the lifting fork is yours – stack crates!" (it came into his tray with the chapter's first lesson)
      kastvelin: { name: 'Kastvélin', intro: 'Hvernig hittir maður í mark?', card: 'Kastarinn er þinn – settu hann á vélmennið!' }, // CHECK  "the throwing machine" · "how do you hit the target?" · the chapter's card after its Lokaverk (beside the throw icon): "the Kastari is yours – put it on the robot!" (it came into his tray with the chapter's first lesson)
      tunglid: { name: 'Tunglið og Mars', intro: 'Hvernig er að vera á tunglinu?', title: 'Geimfarar', card: 'Fallturninn, vogin og stökkmálið eru þín!' }, // CHECK  "the Moon and Mars" · "what is it like on the Moon?" · the chapter's card after its Lokaverk: "astronauts" · "the drop tower, the scale and the jump tape are yours!"
      vinnur: { name: 'Vélmennið vinnur', intro: 'Forrit sem vinna alvöru verk!', title: 'Verkfræðingur', card: 'Teikningagull er þitt – prófaðu það í Mála!' }, // CHECK  "the robot works" · "programs that do real jobs!" · the chapter's card after its Lokaverk: "engineer" · "blueprint gold is yours – try it in Mála!"
      hjolin: { name: 'Hjól og gírar', intro: 'Hvað gera stór og lítil hjól?', title: 'Gírval', card: 'Nú velur þú gír á hvert hjól!' }, // CHECK  "wheels and gears" · "what do big and small wheels do?" · the chapter's card after its Lokaverk (beside the gear icon): "Gírval" (choosing a gear) · "now you pick a gear for every wheel!"
      orka: { name: 'Orka', intro: 'Hvaðan kemur rafmagnið?', title: 'Rafvirki', card: 'Sólarsellan, eldingarpakkinn og skotkubburinn eru þín!' }, // CHECK  "power (energy)" · "where does the electricity come from?" · the chapter's card after its Lokaverk: "electrician" · "the solar cell, the lightning pack and the burst block are yours!" (they came into his tray with the chapter's first lesson)
    },
    final: 'Lokaverk',                              // CHECK  the last lesson of a chapter: "final job"
    chapterDone: 'Þú kláraðir kaflann!',            // CHECK  "you finished the chapter!" – over the chapter's card after its Lokaverk
    start: 'Byrja',                                 // CHECK  the station card's button
    stop: 'Hætta',                                  // CHECK  leave the lesson (his game comes back as it was)
    why: 'Hvers vegna?',                            // CHECK
    ok: 'Flott!',                                   // CHECK  closes the card
    word: 'Orð dagsins',                            // CHECK  "word of the day"
    guess: 'Hvað heldur þú?',                       // CHECK  over the guess card: "what do you think?"
    guessRight: 'Þú giskaðir rétt!',                // CHECK  "you guessed right!" (on the why card)
    guessNew: 'Óvænt! Nú vitum við meira.',         // CHECK  "a surprise! now we know more." (a guess is never wrong)
    steps: {                                        // step lines every lesson says alike
      test: 'Ýttu á Prófa!',                        // CHECK  "press Prófa!" (Hannes points at it)
      tilt: 'Haltu takkanum inni – hallaðu borðinu!', // CHECK  "hold the button down – tilt the table!" (the tilt table: Hannes points at its button)
      moon: 'Ýttu á tunglið!',                      // CHECK  "press the Moon!" (the gravity switch: Hannes points at the Moon)
      mars: 'Ýttu á Mars!',                         // CHECK  "press Mars!"
      again: 'Byrjaðu aftur!',                      // CHECK  "start again!" (Hannes points at the start-again button: the robot goes back for the next try)
      signal: 'Merkið flýgur til Mars…',            // CHECK  "the signal is flying to Mars…" (a lesson far away: the robot starts a few seconds after ▶)
      missed: 'Ekki alveg! Prófaðu aftur.',          // CHECK  "not quite! try again." (a lab run that stopped off its mark: the same step opens again)
      nearly: 'Næstum! Prófaðu aftur.',              // CHECK  "nearly! try again." (chapter 4: a shape or a hop that missed; Sendillinn: a square from the asked one – the same step opens again)
      loop: 'Flott! Nú með Aftur!',                 // CHECK  "great! now with Aftur!" (a lab try that was right but had no Aftur: the same step opens again)
      none: 'Engin keila féll! Byrjaðu aftur.',     // CHECK  "no pin fell! start again." (a drive or a throw at the pins that came to rest with none down: Hannes points at start again)
    },
    notebook: {                                     // the lab notebook (src/ui/notebook.js)
      title: 'Rannsóknabók',                        // CHECK  "lab notebook"
      guessed: 'Ég giskaði',                        // CHECK  "I guessed"
      happened: 'Það gerðist',                      // CHECK  "it happened"
      empty: 'Hér geymast spárnar þínar.',          // CHECK  "your guesses are kept here"
    },
    's1-part': {
      title: 'Fyrsti hlutinn',                      // CHECK  "the first part"
      hook: 'Settu hlut á glóandi hring!',          // CHECK  "put a part on a glowing ring!"
      steps: {
        on: 'Dragðu hjólið á glóandi hringinn!',    // CHECK  "drag the wheel onto the glowing ring!"
        off: 'Pikkaðu á hjólið – Taka af!',         // CHECK  "tap the wheel – Take off!"
        back: 'Ýttu á bognu örina!',                // CHECK  "press the curved arrow!" (undo: it comes back)
        drive: 'Keyrðu með hjólinu sem þú settir!', // CHECK  "drive with the wheel you put on!" (in the hall: a short drive with it)
      },
      done: 'Hlutir smella á – og af aftur!',       // CHECK  "parts click on – and off again!"
      why: ['Hlutir smella á hringina.', 'Ekkert týnist – þú getur alltaf hætt við.'], // CHECK
      word: 'festing',                              // CHECK  "a mount"
      b3: {                                         // band 3: a part and its mirror twin (Spegla)
        hook: 'Settu hlut á og speglaðu hann!',     // CHECK  "put a part on and mirror it!"
        steps: { mirror: 'Pikkaðu á hjólið – Spegla!' }, // CHECK  "tap the wheel – Mirror!"
      },
    },
    's2-servo': {
      title: 'Hvert snýst servóið?',                // CHECK  "which way does the servo turn?"
      hook: 'Hvað gerir armurinn? Prófum hann!',     // CHECK  "what does the arm do? let's try it!" (its arm pokes straight out of the servo's top ring)
      ask: 'Hvar fer armurinn upp og niður?',       // CHECK  "where does the arm go up and down?"
      choices: { out: 'Ofan á', side: 'Á hliðinni' }, // CHECK  "on top" · "on the side"
      steps: {
        try: 'Lækkaðu arminn!',                     // CHECK  "lower the arm!" (in the hall: on top it only turns round itself)
        round: 'Hann snýst bara um sjálfan sig!',   // CHECK  "it only turns round itself!"
        off: 'Taktu arminn af!',                    // CHECK  "take the arm off!" (Hannes points at it)
        on: 'Settu arminn aftur á servóið!',        // CHECK  "put the arm back on the servo!" (both rings glow: his choice)
        side: 'Settu arminn á hringinn á hliðinni!', // CHECK  the hint after two tries on top: "put the arm on the ring on the side!"
        lift: 'Lyftu arminum upp og niður!',        // CHECK  "move the arm up and down!"
        still: 'Snýst bara! Prófaðu hinn hringinn.', // CHECK  "only turns! try the other ring." (on top it turned round itself again)
      },
      done: 'Servóið snýst eins og hurð!',          // CHECK  "the servo turns like a door!"
      why: ['Servóið snýst eins og hurð á lömum.', 'Á hliðinni fer armurinn upp og niður.'], // CHECK
      word: 'snúningsás',                           // CHECK  "axis of rotation"
    },
    's3-lift': {
      title: 'Armur sem lyftir',                    // CHECK  "an arm that lifts"
      hook: 'Lyftu keilunni með klónni!',           // CHECK  "lift the pin with the claw!" (it stands right under the claw)
      steps: {
        open: 'Opnaðu klóna!',                      // CHECK  "open the claw!"
        down: 'Lækkaðu arminn að keilunni!',        // CHECK  "lower the arm to the pin!" (the step ends when the ring turns green)
        close: 'Grænn hringur! Lokaðu klónni!',     // CHECK  "green ring! close the claw!"
        up: 'Lyftu arminum upp!',                   // CHECK  "lift the arm up!"
        fell: 'Keilan valt! Byrjaðu aftur.',        // CHECK  "the pin fell over! start again." (a pin knocked over can't be picked up)
      },
      done: 'Servó, armur og kló lyfta!',           // CHECK  "servo, arm and claw lift!"
      why: ['Servó + armur + kló = lyftari.', 'Opna, niður, loka, upp!'], // CHECK  "servo + arm + claw = a lifter" · "open, down, close, up!" (the four steps he did)
      word: 'griparmur',                            // CHECK  "a gripping arm"
      b2: {                                         // band 2: the pin stands further on – he drives to it
        hook: 'Keyrðu að keilunni og lyftu henni!',  // CHECK  "drive to the pin and lift it!"
        steps: {
          down: 'Lækkaðu arminn – bara smá!',       // CHECK  "lower the arm – just a little!"
          drive: 'Keyrðu hægt að keilunni!',        // CHECK  "drive slowly to the pin!"
        },
      },
    },
    's4-wire': {
      title: 'Fyrsta snúran',                       // CHECK  "the first wire"
      hook: 'Prófum arminn á vélmenninu!',           // CHECK  "let's try the robot's arm!" (its servo has no wire)
      steps: {
        try: 'Lækkaðu arminn!',                     // CHECK  "lower the arm!" (in the hall: nothing moves)
        still: 'Hann hreyfist ekki neitt!',         // CHECK  "it doesn't move at all!"
        wire: 'Dragðu frá rafhlöðunni í servóið!',  // CHECK  "drag from the battery to the servo!"
        lift: 'Hreyfðu arminn!',                    // CHECK  "move the arm!"
      },
      done: 'Rafmagnið kemst í servóið!',           // CHECK  "the power gets to the servo!"
      why: ['Rafmagnið kemur úr rafhlöðunni.', 'Snúran ber það að hlutnum.'], // CHECK
      word: 'rafrás',                               // CHECK  "a circuit"
      b3: {                                         // band 3: the servo and the claw both without a wire
        hook: 'Prófum arminn og klóna!',            // CHECK  "let's try the arm and the claw!" (neither has a wire)
        steps: {
          wire2: 'Nú snúru í klóna líka!',          // CHECK  "now a wire to the claw too!"
          open: 'Opnaðu klóna!',                    // CHECK  "open the claw!"
        },
      },
    },
    's5-tip': {
      title: 'Armurinn hallar',                     // CHECK  "the arm tips it"
      hook: 'Lyftu kassanum með langa arminum!',    // CHECK  "lift the crate with the long arm!"
      ask: 'Stendur hann eða veltur hann?',         // CHECK  "does it stand or tip over?"
      choices: { stays: 'Stendur', tips: 'Veltur' }, // CHECK
      steps: {
        lift: 'Gríptu kassann og lyftu!',           // CHECK  "grab the crate and lift!"
        tipped: 'Úps! Hann valt. Lögum það!',       // CHECK  "oops! it tipped. let's fix it!" (then the workshop opens)
        weight: 'Settu rafhlöðu hinum megin!',      // CHECK  "put a battery on the other side!" (away from the arm)
        more: 'Og aðra rafhlöðu á heilann!',        // CHECK  "and another battery on the brain!"
        again: 'Lyftu kassanum aftur!',             // CHECK  "lift the crate again!"
        tippedAgain: 'Hann valt enn! Byrjaðu aftur.', // CHECK  "it tipped again! start again." (the last try: the robot fell over once more)
      },
      done: 'Þyngdin hinum megin heldur honum uppi!', // CHECK  "the weight on the other side holds it up!"
      why: ['Þungt langt úti = vélmennið hallar.', 'Þyngd hinum megin vegur á móti.'], // CHECK
      word: 'þyngdarpunktur',                       // CHECK  "centre of gravity"
      b2: {                                         // band 2: the guess is a count
        ask: 'Hvað þarf hann margar rafhlöður?',    // CHECK  "how many batteries does it need?" (it has one; it takes three)
        choices: { n1: 'Eina', n2: 'Tvær', n3: 'Þrjár' }, // CHECK
        steps: {
          still: 'Hann veltur enn! Meiri þyngd.',   // CHECK  "it still tips! more weight."
          more: 'Settu aðra rafhlöðu á heilann!',   // CHECK  "put another battery on the brain!"
        },
      },
    },
    's6-mine': {
      title: 'Vélmennið mitt',                      // CHECK  "my robot"
      hook: 'Veifaðu – og ýttu kassa á línuna!',    // CHECK  "wave – and push a crate onto the line!"
      steps: {
        build: 'Bættu á vélmennið þitt – svo Prófa!', // CHECK  "add to your robot – then Prófa!" (the chapter's parts, anywhere; Hannes points at Prófa)
        wave: 'Veifaðu með arminum!',               // CHECK  "wave with the arm!" (arm up and down)
        push: 'Ýttu kassanum á svörtu línuna!',     // CHECK  "push the crate onto the black line!"
      },
      done: 'Vélmennið þitt kann þetta!',           // CHECK  "your robot can do this!"
      why: ['Vélmennið þitt kann margt!', 'Þú smíðaðir það og prófaðir sjálfur!'], // CHECK  "your robot can do a lot!" · "you built it and tested it yourself!"
      word: 'verkfræðingur',                        // CHECK  "engineer"
    },
    'c0-tape': {
      title: 'Málbandið',                            // CHECK  "the tape"
      hook: 'Hve langt er flaggið? Mælum það!',     // CHECK  "how far away is the flag? let's measure it!" (Hannes's flag drops onto the floor)
      ask: 'Hve margir reitir eru að flagginu?',    // CHECK  "how many squares are there to the flag?"
      squares: ['{n} reitur', '{n} reitir'],        // CHECK  a choice on the card: "{n} square(s)" (three numbers, the truth among them)
      steps: {
        drive: 'Keyrðu að flagginu og stoppaðu!',   // CHECK  "drive to the flag and stop!" (the tape unrolls when it stops)
        flag: 'Næstum! Stoppaðu hjá flagginu.',     // CHECK  "almost! stop by the flag." (it stopped more than a square away: he drives on)
      },
      done: 'Málbandið taldi reitina!',              // CHECK  "the tape counted the squares!"
      why: ['Einn reitur er alltaf jafn langur.', 'Við teljum reitina. Það er mæling!'], // CHECK
      word: 'mæling',                               // CHECK  "a measurement"
    },
    'c0-clock': {
      title: 'Skeiðklukkan',                         // CHECK  "the stopwatch"
      hook: 'Hvað ertu lengi í mark?',              // CHECK  "how long does it take you to the finish?"
      ask: 'Hvað tekur það margar sekúndur?',       // CHECK  "how many seconds does it take?"
      choices: { n1: '1 sekúnda', n2: '2 sekúndur', n3: '3 sekúndur' }, // CHECK  (the line lies where his robot needs one of them)
      steps: {
        drive: 'Sjáðu marklínuna! Keyrðu yfir hana!', // CHECK  "look at the finish line! drive over it!" (Hannes points at it; the stopwatch starts as he moves off)
        driveSlow: 'Á sniglinum núna! Keyrðu í mark!', // CHECK  "on the snail now! drive to the finish!" (a 3-second try: also said before the guess, so he knows)
        drive2: 'Aftur í mark! Sami tími?',          // CHECK  "to the finish again! the same time?" (the second try, at the same line)
      },
      done: 'Klukkan stoppaði sjálf í markinu!',     // CHECK  "the clock stopped by itself at the finish!"
      why: ['Sekúnda er alltaf jafn löng.', 'Klukkan telur sekúndur eins og reiti.'], // CHECK
      word: 'sekúnda',                              // CHECK  "a second"
    },
    'c0-book': {
      title: 'Rannsóknabókin',                       // CHECK  "the lab notebook"
      hook: 'Hvað fella margar keilur? Spáðu fyrst!', // CHECK  "how many pins fall? guess first!"
      ask: 'Fáar keilur eða margar?',                // CHECK  "few pins or many?"
      choices: { n2: 'Fáar', n7: 'Margar' },         // CHECK  "few" · "many"
      steps: { drive: 'Keyrðu á keilurnar!' },        // CHECK  "drive into the pins!"
      done: 'Bókin geymir spána þína!',              // CHECK  "the book keeps your guess!"
      why: ['Fyrst spáum við, svo prófum við.', 'Bókin man hvað við lærðum.'], // CHECK
      word: 'tilgáta',                              // CHECK  "a hypothesis"
    },
    'c1-crash': {
      title: 'Fyrsti skellurinn',                    // CHECK  "the first crash"
      hook: 'Keyrðu beint á fremstu keiluna!',       // CHECK  "drive straight at the front pin!" (he starts at the head of the lane)
      ask: 'Fellur bara ein keila – eða margar?',    // CHECK  "does just one pin fall – or many?"
      choices: { n1: 'Bara ein', n9: 'Margar' },     // CHECK  "just one" · "many"
      steps: { drive: 'Keyrðu á keilurnar!' },       // CHECK  "drive into the pins!"
      done: 'Keilur fella aðrar keilur!',            // CHECK  "pins knock down other pins!"
      why: ['Vélmennið gefur keilunni hreyfinguna sína.', 'Keilan fellir svo næstu keilur.'], // CHECK  "the robot gives the pin its motion" · "the pin then knocks the next pins"
      word: 'árekstur',                             // CHECK  "a collision"
      b2: {                                         // band 2: a count
        ask: 'Hvað falla margar keilur?',            // CHECK  "how many pins fall?"
        choices: { n3: 'Fáar', n6: 'Um sex', n10: 'Allar tíu' }, // CHECK  "few" · "about six" · "all ten"
      },
    },
    'c1-rolls': {
      title: 'Mörg köst',                            // CHECK  "many rolls"
      hook: 'Köstum þrisvar á keilurnar!',           // CHECK  "let's roll at the pins three times!"
      ask: 'Falla jafn margar í hvert sinn?',        // CHECK  "do as many fall each time?"
      choices: { same: 'Já, jafn margar', differ: 'Nei, misjafnt' }, // CHECK  "yes, as many" · "no, it varies"
      steps: {
        roll1: 'Fyrsta kast! Miðaðu og keyrðu!',     // CHECK  "first roll! aim and drive!" (from the pad: he turns to aim himself)
        again: 'Aftur á byrjunarreit – næsta kast!', // CHECK  "back to the start – next roll!" (Hannes points at the start-again button; the pins stand up again)
        roll2: 'Annað kast – keyrðu á keilurnar!',   // CHECK  "second roll – drive into the pins!"
        roll3: 'Þriðja kast – keyrðu á keilurnar!',  // CHECK  "third roll – …"
        roll4: 'Fjórða kast – keyrðu á keilurnar!',  // CHECK  "fourth roll – …" (band 2)
        roll5: 'Fimmta kast – keyrðu á keilurnar!',  // CHECK  "fifth roll – …" (band 2)
      },
      done: 'Mörg köst segja meira en eitt!',        // CHECK  "many rolls tell more than one!"
      why: ['Eitt kast getur verið heppni.', 'Mörg köst segja okkur meira.'], // CHECK
      word: 'heppni',                               // CHECK  "luck"
      b2: { hook: 'Köstum fimm sinnum á keilurnar!' }, // CHECK  "let's roll at the pins five times!"
    },
    'c1-domino': {
      title: 'Dómínóbilið',                          // CHECK  "the domino gap"
      hook: 'Ég raðaði kubbum. Bilin stækka!',       // CHECK  "I set up blocks. the gaps grow!" (a row of dominoes, each gap longer)
      ask: 'Falla allir kubbarnir?',                 // CHECK  "do all the blocks fall?"
      choices: { n6: 'Allir', n3: 'Bara sumir' },    // CHECK  "all" · "only some"
      steps: {
        down: 'Lækkaðu arminn – hann ýtir kubbunum!', // CHECK  "lower the arm – it pushes the blocks!" (the claw at the dominoes' height: the drive creeps; says why the arm goes down)
        push: 'Keyrðu hægt á fyrsta kubbinn!',      // CHECK  "drive slowly at the first block!"
        near: 'Vélmennið ýtti of langt. Byrjum aftur!', // CHECK  "the robot pushed too far. let's start again!" (it reached a domino the chain hadn't)
      },
      done: 'Of langt bil – keðjan slitnaði!',       // CHECK  "too long a gap – the chain broke!"
      why: ['Hver kubbur verður að ná þeim næsta.', 'Ef bilið er of langt slitnar keðjan.'], // CHECK  "each block must reach the next" · "if the gap is too long the chain breaks"
      word: 'keðjuverkun',                          // CHECK  "a chain reaction"
      b2: {                                         // band 2: a count
        ask: 'Hvað falla margir kubbar?',            // CHECK  "how many blocks fall?"
        choices: { n2: 'Tveir', n4: 'Fjórir', n6: 'Allir sex' }, // CHECK  "two" · "four" · "all six"
      },
    },
    'c1-bowler': {
      title: 'Keilarinn',                            // CHECK  "the bowler"
      hook: 'Láttu boltann fella keilurnar!',        // CHECK  "let the ball knock the pins down!" (not the robot)
      steps: {
        push: 'Ýttu boltanum og stoppaðu svo!',     // CHECK  "push the ball, then stop!"
        near: 'Of langt! Stoppaðu fyrr – byrjum aftur.', // CHECK  "too far! stop sooner – let's start again." (the robot reached the pins: that try doesn't count)
      },
      done: 'Boltinn bar hreyfinguna áfram!',        // CHECK  "the ball carried the motion on!"
      why: ['Boltinn ber hreyfinguna áfram.', 'Vélmennið ýtir – boltinn fellir.'], // CHECK  "the ball carries the motion on" · "the robot pushes – the ball knocks down"
      word: 'skriðþungi',                           // CHECK  "momentum"
    },
    'c1-fast': {
      title: 'Hratt eða hægt?',                      // CHECK  "fast or slow?"
      hook: 'Ýtum keilukúlunni hægt – og svo hratt!', // CHECK  "let's push the bowling ball slowly – and then fast!" (Hannes's heavy ball)
      ask: 'Hvort fellir fleiri keilur?',            // CHECK  "which knocks more pins?"
      choices: { slow: 'Hægt', fast: 'Hratt' },      // CHECK  "slowly" · "fast" (with the snail and the hare)
      steps: {
        slow: 'Ýttu á snigilinn!',                   // CHECK  "tap the snail!" (the speed switch: slow)
        push1: 'Ýttu kúlunni smá og stoppaðu!',      // CHECK  "push the ball a little and stop!" (a short push)
        again: 'Aftur á byrjunarreit!',              // CHECK  "back to the start!"
        fast: 'Ýttu nú á hérann!',                   // CHECK  "now tap the hare!" (the speed switch: fast)
        push2: 'Ýttu aftur smá – nú hratt!',         // CHECK  "push a little again – fast now!" (the same short push, on the hare)
        near: 'Of langt! Stoppaðu fyrr – byrjum aftur.', // CHECK  "too far! stop sooner – let's start again." (the robot reached the pins: that try doesn't count)
      },
      done: 'Hraðari kúla fellir fleiri!',           // CHECK  "a faster ball knocks more!"
      results: {                                    // what Hannes says instead when the tries showed something else
        same: 'Jafn margar í þetta sinn!',           // CHECK  "as many this time!"
        slow: 'Hæga kúlan felldi fleiri núna!',      // CHECK  "the slow ball knocked more this time!" (a hare push much shorter than the snail's)
      },
      why: ['Hröð kúla ber meiri hreyfingu.', 'Hún ýtir keilunum fastar.'], // CHECK  "a fast ball carries more motion" · "it pushes the pins harder"
      word: 'hraði',                                // CHECK  "speed"
    },
    'c1-fair': {
      title: 'Sanngjörn prófun',                     // CHECK  "a fair test"
      hook: 'Sjáðu hvað ég prófa!',                  // CHECK  "look what I test!" (Hannes shows first, the player only watches)
      ask: 'Hvað réði úrslitum?',                    // CHECK  "what decided it?" (the card shows the two runs he watched, the two things that changed glowing)
      choices: { weight: 'Þyngdin', speed: 'Hraðinn', unsure: 'Veit ekki' }, // CHECK  "the weight" · "the speed" · "don't know"
      steps: {
        lightSlow: 'Fyrst létt og hægt. Horfðu!',    // CHECK  "first light and slow. watch!" (the robot drives itself to Hannes's line)
        heavyFast: 'Nú þyngra og hraðar. Horfðu!',   // CHECK  "now heavier and faster. watch!" (two battery boxes pop on, the switch goes to the hare)
        weight: 'Tvennt breyttist! Prófum þyngdina.',  // CHECK  "two things changed! let's test the weight." (only the speed switch is awake: the snail, as in the first run)
        heavySlow: 'Þungur og hægur. Ýttu á örina!',  // CHECK  "heavy and slow. tap the arrow!" (the robot drives itself to Hannes's line)
        off: 'Rafhlöður burt! Ýttu á hérann.',      // CHECK  "batteries off! tap the hare." (the boxes pop off, only the speed switch is awake)
        lightFast: 'Léttur og hraður. Ýttu á örina!', // CHECK  "light and fast. tap the arrow!"
        few: 'Bara fáar keilur féllu.',              // CHECK  "only a few pins fell." (after Hannes's first run)
        won: 'Margar! Þyngdin vann!',                // CHECK  "many! the weight won!" (Hannes, proud, after his second run)
        little: 'Þyngdin breytti litlu!',            // CHECK  "the weight changed little!" (the heavy robot on the snail)
      },
      done: 'Breyttu bara einu í einu!',             // CHECK  "change just one thing at a time!"
      results: {                                    // what Hannes says instead when the speed turned out to be it
        speed: 'Það var hraðinn! Ég hafði rangt!',     // CHECK  "it was the speed! I was wrong!" (Hannes's mistake: funny)
      },
      why: ['Breytum bara einu í einu.', 'Annars vitum við ekki hvað virkaði.'], // CHECK  "let's change just one thing at a time" · "otherwise we don't know what worked"
      word: 'breyta',                               // CHECK  "a variable – something you change"
    },
    'c1-heavy': {
      title: 'Þungt eða létt?',                      // CHECK  "heavy or light?"
      hook: 'Léttur bolti eða þung kúla?',           // CHECK  "a light ball or a heavy ball?" (Hannes's program pushes both the same: a fair test)
      ask: 'Hvor fellir fleiri keilur?',             // CHECK  "which one knocks more pins?"
      choices: { beach: 'Létti boltinn', bowling: 'Þunga kúlan' }, // CHECK  "the light ball" · "the heavy ball"
      steps: {
        light: 'Fyrst létti boltinn. Ýttu á ▶!',     // CHECK  "first the light ball. press ▶!" (Hannes's one-block program pushes it)
        swap: 'Aftur á byrjunarreit – nú þunga kúlan!', // CHECK  "back to the start – now the heavy ball!"
        heavy: 'Nú þunga kúlan – alveg eins!',         // CHECK  "now the heavy ball – just the same!" (Hannes points at ▶: the same program)
        near: 'Of langt! Stoppaðu fyrr – byrjum aftur.', // CHECK  "too far! stop sooner – let's start again."
      },
      done: 'Kúlan er þín! Hún bíður við brautina.', // CHECK  "the ball is yours! it waits by the lane." (the chapter's prize: the heavy ball)
      results: {                                    // what Hannes says instead when the tries showed something else
        same: 'Jafn margar! Kúlan er samt þín.',     // CHECK  "as many! the ball is yours anyway."
        beach: 'Óvænt! Kúlan er samt þín.',          // CHECK  "a surprise! the ball is yours anyway."
      },
      why: ['Þungan bolta er erfitt að stöðva.', 'Þess vegna fellir hann fleiri keilur.'], // CHECK  "a heavy ball is hard to stop" · "that's why it knocks more pins"
      word: 'þyngd',                                // CHECK  "weight"
    },
    'c2-hannes': {
      title: 'Forritaðu Hannes',                     // CHECK  "program Hannes"
      hook: 'Ég bjó til forrit fyrir vélmennið mitt.', // CHECK  "I made a program for my robot." (it lacks a turn)
      ask: 'Hvert fer vélmennið?',                   // CHECK  "where does the robot go?"
      choices: { goal: 'Á stjörnuna', crate: 'Á kassann' }, // CHECK  "to the star" · "into the crate"
      steps: {
        watch: 'Keyrðu forritið mitt!',              // CHECK  "run my program!" (Hannes points at ▶)
        oops: 'Úps! Hann gerði bara það sem stóð.',  // CHECK  "oops! it only did what was written."
        fix: 'Hann þarf að beygja. Bættu við beygju!', // CHECK  "it needs to turn. add a turn!" (Hannes points at ↺ in the box)
        here: 'Settu beygjuna hérna á milli!',        // CHECK  the hint after two misses: "put the turn here, in between!" (he points at the second block)
      },
      done: 'Nú komst hann á stjörnuna!',            // CHECK  "now it got to the star!"
      why: ['Tölva gerir nákvæmlega það sem stendur…', '…ekki það sem við meinum!'], // CHECK  "a computer does exactly what is written…" · "…not what we mean!"
      word: 'forrit',                               // CHECK  "a program"
    },
    'c2-steps': {
      title: 'Fyrstu skrefin',                       // CHECK  "the first steps"
      hook: 'Hvað fer Áfram 1 langt?',               // CHECK  "how far does Áfram 1 go?"
      ask: 'Hvað fer hann marga reiti?',             // CHECK  "how many squares does it go?"
      choices: { n1: 'Einn reit', n2: 'Tvo reiti', n3: 'Þrjá reiti' }, // CHECK  "one square" · "two squares" · "three squares"
      steps: {
        one: 'Keyrðu og teldu reitina!',             // CHECK  "run it and count the squares!"
        oneSquare: 'Hann fór einn reit!',            // CHECK  "it went one square!" (Áfram 1)
        count: 'Teldu reitina að stjörnunni. Veldu töluna!', // CHECK  "count the squares to the star. pick the number!" (he points at the block: a tap opens its numbers)
        four: 'Ýttu á kubbinn og veldu fjóra!',      // CHECK  the hint: "tap the block and pick four!"
      },
      done: 'Beint á stjörnuna!',                    // CHECK  "right on the star!"
      why: ['Vélmennið gerir nákvæmlega það sem stendur.', 'Eitt skref í einu, í röð.'], // CHECK  "the robot does exactly what is written" · "one step at a time, in order"
      word: 'röð',                                  // CHECK  "order (a sequence)"
      b2: {                                         // band 2: the star 6 squares ahead (more than one block)
        count: 'Langt! Notaðu tvo kubba.',            // CHECK  "far! use two blocks." (the star is far away)
        four: 'Fimm og einn eru sex!',                // CHECK  the hint: "five and one are six!"
      },
    },
    'c2-line': {
      title: 'Talnalínan',                           // CHECK  "the number line"
      hook: 'Sjáðu tölurnar á gólfinu!',             // CHECK  "look at the numbers on the floor!" (the strip beside the robot's way: 0 … 7)
      ask: 'Hvar lendir hann eftir þrjá og tvo?',   // CHECK  "where does it land after three and two?" (Áfram 3, Áfram 2)
      choices: { n4: 'Á fjórum', n5: 'Á fimm', n6: 'Á sex' }, // CHECK  "on four" · "on five" · "on six"
      steps: {
        hop: 'Keyrðu og sjáðu hvar hann lendir!',    // CHECK  "run it and see where it lands!"
        five: 'Þrír og tveir eru fimm!',             // CHECK  "three and two are five!"
        six: 'Láttu hann lenda á sex!',              // CHECK  "make it land on six!" (he points at the second block)
        plus: 'Þrír og þrír eru sex!',               // CHECK  the hint: "three and three are six!"
      },
      done: 'Beint á sex!',                          // CHECK  "right on six!"
      why: ['Að leggja saman er að fara áfram.', 'Þrír og þrír í viðbót eru sex.'], // CHECK  "adding is going forward" · "three and three more are six"
      word: 'talnalína',                            // CHECK  "a number line"
    },
    'c2-turn': {
      title: 'Beygjan',                              // CHECK  "the turn"
      hook: 'Stjarnan er fyrir handan hornið!',      // CHECK  "the star is round the corner!"
      ask: 'Hvert á hann að beygja?',                // CHECK  "which way must it turn?"
      choices: { left: 'Til vinstri', right: 'Til hægri' }, // CHECK  "to the left" · "to the right"
      steps: {
        turn: 'Beygðu og keyrðu að stjörnunni!',     // CHECK  "turn and drive to the star!"
        then: 'Áfram, beygja, áfram!',               // CHECK  the hint: "forward, turn, forward!" (Hannes points at the end of his row)
        spin: 'Snúðu honum heilan hring!',           // CHECK  "turn it a whole way round!"
        round: 'Ekki heill hringur! Prófaðu aftur.', // CHECK  "not a whole way round! try again."
        four: 'Fjórar beygjur, allar eins!',         // CHECK  the hint: "four turns, all the same!"
      },
      done: 'Fjórir fjórðungar – heill hringur!',    // CHECK  "four quarters – a whole turn!"
      why: ['Fjórir fjórðungar eru heill hringur.', 'Vinstri er vinstri vélmennisins.'], // CHECK  "four quarters make a whole turn" · "left is the robot's left" (it faced him: its left was the screen's right)
      word: 'fjórðungur',                           // CHECK  "a quarter"
      b2: {                                         // band 2: the star round two corners
        hook: 'Stjarnan er handan við tvö horn!',    // CHECK  "the star is round two corners!"
        then: 'Tvær beygjur, báðar eins!',           // CHECK  the hint: "two turns, both the same!" (both to the robot's left)
      },
    },
    'c2-dance': {
      title: 'Danspartý',                            // CHECK  "dance party"
      hook: 'Ég bjó til dans! Horfðu á.',            // CHECK  "I made a dance! watch."
      steps: {
        watch: 'Keyrðu dansinn minn!',               // CHECK  "run my dance!"
        next: 'Haltu dansinum áfram!',               // CHECK  "carry the dance on!" (a speech block may join in)
        pattern: 'Vinstri, hægri – aftur og aftur!', // CHECK  the hint: "left, right – again and again!"
      },
      done: 'Flottur dans! Hann fór á hilluna þína.', // CHECK  "a great dance! it went on your shelf." (Forritin mín)
      why: ['Sama röð gefur sama dans.', 'Vinstri, hægri, aftur og aftur: mynstur!'], // CHECK  "the same order gives the same dance" · "left, right, again and again: a pattern!"
      word: 'mynstur',                              // CHECK  "a pattern"
      b2: {                                         // band 2: an ABB dance
        pattern: 'Vinstri, hægri, hægri – og aftur!', // CHECK  the hint: "left, right, right – and again!"
      },
    },
    'c2-pins': {
      title: 'Keiluforritið',                        // CHECK  "the bowling program"
      hook: 'Forritið mitt keyrir á keilurnar!',     // CHECK  "my program drives at the pins!"
      ask: 'Falla sömu keilur í hvert sinn?',        // CHECK  "do the same pins fall each time?"
      choices: { same: 'Já, alltaf eins', differ: 'Nei, misjafnt' }, // CHECK  "yes, always the same" · "no, it varies"
      steps: {
        run1: 'Ýttu á ▶ og horfðu!',                 // CHECK  "press ▶ and watch!" (Hannes's program row opens by itself)
        again: 'Aftur á byrjunarreit – næsta ferð!', // CHECK  "back to the start – the next run!" (points at the start-again button; the pins stand up again)
        run2: 'Keyrðu forritið aftur!',              // CHECK  "run the program again!"
        run3: 'Og einu sinni enn!',                  // CHECK  "and once more!"
      },
      done: 'Forritið gerir alltaf eins!',           // CHECK  "the program always does the same!"
      why: ['Forritið gerir alltaf eins.', 'Höndin okkar gerir aldrei alveg eins.'], // CHECK  "the program always does the same" · "our hand never does quite the same"
      word: 'nákvæmni',                             // CHECK  "precision"
    },
    'c2-bugs': {
      title: 'Finndu villuna',                       // CHECK  "find the bug" – the chapter's Lokaverk (LEARNING's Villuveiðar)
      hook: 'Forritið mitt á að fara á stjörnuna!',  // CHECK  "my program should go to the star!" (where it really goes is the guess)
      ask: 'Hvert fer vélmennið?',                   // CHECK  "where does the robot go?"
      choices: { goal: 'Á stjörnuna', crate: 'Á kassana' }, // CHECK  "to the star" · "into the crates"
      steps: {
        watch: 'Keyrðu forritið mitt!',              // CHECK  "run my program!"
        bug: 'Flott villa! Finnum hana saman.',      // CHECK  "a great bug! let's find it together."
        fix: 'Hvaða kubbur er vitlaus? Lagaðu hann!', // CHECK  "which block is wrong? fix it!" (the trail shows where it went off)
        number: 'Þessi tala er of stór!',            // CHECK  the hint: "this number is too big!" (he points at it)
        turn: 'Þessi beygja fer vitlausa leið!',     // CHECK  the band-2 hint: "this turn goes the wrong way!"
      },
      done: 'Villan er fundin! Forritið virkar.',    // CHECK  "the bug is found! the program works."
      why: ['Flott villa! Nú vitum við meira.', 'Prófum kubb fyrir kubb og berum saman.'], // CHECK  "a great bug! now we know more" · "let's test block by block and compare"
      word: 'villuleit',                            // CHECK  "bug hunting (debugging)"
    },
    'c3-tip': {
      title: 'Turninn valt',                         // CHECK  "the tower tipped"
      hook: 'Turnbíllinn minn stendur á borðinu!',   // CHECK  "my tower car stands on the table!" (the tilt table; two weights up on its head)
      ask: 'Veltur hann snemma eða seint?',          // CHECK  "does it tip early or late?" (after few notches or many)
      choices: { n5: 'Snemma', n10: 'Seint' },       // CHECK  "early" · "late"
      done: 'Hann valt yfir brúnina!',               // CHECK  "it tipped over the edge!"
      why: ['Þyngdarpunkturinn fór út fyrir hjólin.', 'Þá veltur vélmennið.'], // CHECK  "the centre of weight went outside the wheels" · "then the robot tips over"
      word: 'þyngdarpunktur',                       // CHECK  "centre of weight"
      b2: {                                         // band 2: a count of notches
        ask: 'Á hvaða haki veltur hann?',            // CHECK  "at which notch does it tip?"
        choices: { n5: 'Um fimm', n10: 'Um tíu', n14: 'Efst' }, // CHECK  "about five" · "about ten" · "at the top"
      },
    },
    'c3-legs': {
      title: 'Tveir, þrír, fjórir',                  // CHECK  "two, three, four"
      hook: 'Þessi bíll er bara á tveimur hjólum.',  // CHECK  "this car is only on two wheels."
      ask: 'Getur hann staðið á tveimur hjólum?',    // CHECK  "can it stand on two wheels?"
      choices: { stands: 'Já, hann stendur', nose: 'Nei, hann dettur' }, // CHECK  "yes, it stands" · "no, it falls"
      steps: {
        drive: 'Keyrðu! Hvað gerist?',               // CHECK  "drive! what happens?" (it scrapes along on its nose)
        nose: 'Hann datt á nefið!',                  // CHECK  "it fell on its nose!"
        caster: 'Settu kúluhjól undir nefið!',       // CHECK  "put a ball wheel under its nose!" (the Kúluhjól in the tray)
        level: 'Keyrðu aftur á þremur hjólum!',      // CHECK  "drive again on three wheels!"
      },
      done: 'Þrír fætur – hann stendur!',            // CHECK  "three feet – it stands!"
      why: ['Tveir fætur eru lína. Hún veltur.', 'Þrír fætur eru þríhyrningur. Hann stendur!'], // CHECK  "two feet are a line – it tips" · "three feet are a triangle – it stands!"
      word: 'þrífótur',                             // CHECK  "a tripod"
    },
    'c3-low': {
      title: 'Uppi eða niðri?',                      // CHECK  "up or down?" (the weights: a question, so the title doesn't give the answer away)
      hook: 'Lóðin eru uppi á hausnum á honum.',     // CHECK  "the weights are up on its head."
      ask: 'Hvort stendur lengur á borðinu?',        // CHECK  "which stands longer on the table?"
      choices: { high: 'Lóð uppi', low: 'Lóð niðri' }, // CHECK  "weights up" · "weights down"
      steps: {
        off: 'Taktu lóðin af hausnum!',              // CHECK  "take the weights off its head!" (a tap on the bottom one: Taka af)
        low: 'Settu lóð neðst að framan!',           // CHECK  "put a weight low at the front!"
        more: 'Settu hitt lóðið ofan á það!',        // CHECK  "put the other weight on top of it!"
        again: 'Hallaðu borðinu aftur!',             // CHECK  "tilt the table again!"
      },
      done: 'Þungt neðst – hann stóð lengur!',       // CHECK  "heavy low – it stood longer!"
      why: ['Þungt neðst er stöðugt.', 'Þungt efst vaggar og veltur.'], // CHECK  "heavy low is steady" · "heavy high wobbles and tips"
      word: 'stöðugur',                             // CHECK  "steady"
    },
    'c3-wide': {
      title: 'Breitt eða mjótt?',                    // CHECK  "wide or narrow?"
      hook: 'Hærri turn! Nú prófum við hjólin.',   // CHECK  "a taller tower! now we test the wheels." (another car than chapter 3's others: three Lóð on its head)
      ask: 'Hvor stendur lengur á borðinu?',         // CHECK  "which stands longer on the table?"
      choices: { narrow: 'Mjór bíll', wide: 'Breiður bíll' }, // CHECK  "a narrow car" · "a wide car"
      steps: {
        wide: 'Ég setti hjólin langt út. Prófaðu!',  // CHECK  "I put the wheels far out. test it!" (the same car, its wheels on short arms)
        again: 'Hallaðu borðinu aftur!',             // CHECK  "tilt the table again!"
      },
      done: 'Breiðari bíll stendur lengur!',         // CHECK  "a wider car stands longer!"
      why: ['Breiðir fætur gefa punktinum meira pláss.', 'Þess vegna standa kranar gleitt.'], // CHECK  "wide feet give the dot more room" · "that is why cranes stand with legs wide apart"
      word: 'breidd',                               // CHECK  "width"
    },
    'c3-weird': {
      title: 'Skrítið virkar líka',                  // CHECK  "weird works too"
      hook: 'Skrítna vélmennið mitt! Kemst það í mark?', // CHECK  "my weird robot! does it make it to the finish?" (a wheel on its head, two arms, a horn)
      steps: { drive: 'Keyrðu yfir marklínuna!' },   // CHECK  "drive over the finish line!"
      done: 'Skrítið vélmenni komst líka í mark!',   // CHECK  "a weird robot made it to the finish too!"
      why: ['Það eru margar leiðir að markinu.', 'Skrítið vélmenni getur líka unnið!'], // CHECK  "there are many ways to the goal" · "a weird robot can win too!"
      word: 'hönnun',                               // CHECK  "design"
    },
    'c3-final': {
      title: 'Turninn stendur',                      // CHECK  "the tower stands" – the chapter's Lokaverk (after Turninn valt, "the tower tipped")
      hook: 'Turnbíllinn minn veltur alltaf! Lagaðu hann!', // CHECK  "my tower car always tips over! fix it!" (two weights up on its head)
      ask: 'Heldur hann núna alla leið upp?',        // CHECK  "does it hold now, all the way up?" (his fixed car, before its first try)
      choices: { holds: 'Já, hann heldur!', falls: 'Nei, hann veltur' }, // CHECK  "yes, it holds!" · "no, it tips over"
      steps: {
        fix: 'Gerðu hann stöðugan – á þinn hátt!',  // CHECK  "make it steady – your own way!" (any part, any ring; then Prófa)
        top: 'Hallaðu borðinu alla leið upp!',       // CHECK  "tilt the table all the way up!"
        tipped: 'Hann valt! Lögum hann betur.',      // CHECK  "it tipped! let's fix it better." (back to the workshop by itself)
        both: 'Prófaðu bæði: breitt og þungt neðst!', // CHECK  the hint after one tip: "try both: wide and heavy at the bottom!"
        side: 'Settu lóðin hlið við hlið!',          // CHECK  the hint after two tips: "put the weights side by side!" (Hannes points at the Lóð)
      },
      done: 'Hann komst alla leið upp!',             // CHECK  "it made it all the way up!" (to the top notch, or held there)
      why: ['Þungt neðst og breitt – þá heldur hann.', 'Prófaðu, lagaðu og prófaðu aftur!'], // CHECK  "heavy low and wide – then it holds" · "test, fix and test again!"
      word: 'endurbót',                             // CHECK  "an improvement" (test, fix, test again)
    },
    'c4-square': {
      title: 'Ferningurinn',                         // CHECK  "the square"
      hook: 'Vélmennið mitt teiknar með penna!',     // CHECK  "my robot draws with a pen!" (Teiknarinn: the pen sits between its wheels)
      ask: 'Hvað teiknar penninn?',                  // CHECK  "what does the pen draw?" (Hannes's 8 blocks: forward and a right turn, four times)
      choices: { square: 'Ferning', stairs: 'Tröppur' }, // CHECK  "a square" · "stairs"
      steps: {
        watch: 'Keyrðu átta kubbana mína!',          // CHECK  "run my eight blocks!"
        eight: 'Átta kubbar – einn ferningur!',      // CHECK  "eight blocks – one square!"
        fold: 'Nú með Aftur! Hve oft?',              // CHECK  "now with Aftur (the repeat block)! how many times?" (his Aftur does it twice: half a square)
        four: 'Ferningur hefur fjórar hliðar!',     // CHECK  the hint: "a square has four sides!" (he points at the Aftur's number)
      },
      done: 'Sami ferningur með færri kubbum!',      // CHECK  "the same square with fewer blocks!"
      why: ['Aftur 4 = sama verkið 4 sinnum.', 'Forritið styttist en ferðin er sú sama.'], // CHECK  "Aftur 4 = the same job 4 times" · "the program gets shorter but the trip is the same"
      word: 'endurtekning',                         // CHECK  "repetition (a loop)"
      b2: {
        steps: {
          fold: 'Búðu til ferninginn með Aftur!',    // CHECK  band 2: "make the square with Aftur!" (from an empty row)
          four: 'Notaðu Aftur með áfram og beygju!',  // CHECK  band 2's hint: "use Aftur with forward and a turn!"
        },
      },
    },
    'c4-ears': {
      title: 'Hvar er penninn?',                     // CHECK  "where is the pen?"
      hook: 'Teiknarinn er með tvo penna!',          // CHECK  "the drawing robot has two pens!" (one in its middle, a pink one on its front)
      ask: 'Hvor penninn teiknar ferning?',          // CHECK  "which pen draws a square?"
      choices: { frontPen: 'Fremri penninn', middlePen: 'Miðjupenninn' }, // CHECK  "the front pen" · "the middle pen"
      steps: {
        watch: 'Keyrðu og horfðu á pennana!',        // CHECK  "run it and watch the pens!"
        ears: 'Fremri penninn teiknaði eyru!',       // CHECK  "the front pen drew ears!" (it swings round every turn)
        spin: 'Nú snýst hann heilan hring!',         // CHECK  "now it turns a whole circle!" (on the spot)
      },
      done: 'Miðjupenninn stóð kyrr á punktinum!',   // CHECK  "the middle pen stayed still on its dot!"
      why: ['Í beygju fer fremri penninn í hring.', 'Miðjupenninn snýst bara á staðnum.'], // CHECK  "in a turn the front pen goes round in a circle" · "the middle pen only turns on the spot"
      word: 'snúningsmiðja',                        // CHECK  "the centre a thing turns round"
    },
    'c4-count': {
      title: 'Teljum og endurtökum',                 // CHECK  "let's count and repeat"
      hook: 'Hoppum eftir tölunum á gólfinu!',       // CHECK  "let's hop along the numbers on the floor!"
      ask: 'Hvar lendir hann eftir þrjú hopp?',      // CHECK  "where does it land after three hops?" (Aftur 3 of forward 2)
      choices: { n3: 'Á þremur', n5: 'Á fimm', n6: 'Á sex' }, // CHECK  "on three" · "on five" · "on six"
      steps: {
        hop: 'Keyrðu! Þrjú hopp, tveir í hverju.',   // CHECK  "run it! three hops, two in each."
        six: 'Þrjú hopp af tveimur gera sex!',     // CHECK  "three hops of two make six!"
        four: 'Láttu hann lenda á fjórum!',          // CHECK  "make it land on four!" (with the Aftur: it does two hops of one now)
        twice: 'Tvö hopp – hve langt hvert?',        // CHECK  the hint: "two hops – how far each?" (he points at the forward block inside)
      },
      done: 'Beint á töluna!',                       // CHECK  "right on the number!"
      why: ['2 + 2 + 2 = 6.', 'Það eru 3 sinnum 2!'], // CHECK  "2 + 2 + 2 = 6" · "that is 3 times 2!"
      word: 'margföldun',                           // CHECK  "multiplication"
      b2: {
        steps: {
          four: 'Lentu á sex með tveimur hoppum!',   // CHECK  band 2: "land on six with two hops!" (Aftur 2: how far each hop?)
        },
      },
    },
    'c4-rect': {
      title: 'Rétthyrningurinn',                     // CHECK  "the rectangle"
      hook: 'Teiknum langan kassa á gólfið!',        // CHECK  "let's draw a long box on the floor!"
      ask: 'Hve marga reiti fer hann hringinn?',    // CHECK  "how many squares does it go round?"
      choices: { n4: 'Fjórir', n6: 'Sex', n8: 'Átta' }, // CHECK  "four" · "six" · "eight"
      steps: {
        watch: 'Keyrðu og teldu reitina!',           // CHECK  "run it and count the squares!"
        round: '2 + 1 + 2 + 1 = 6 reitir!',          // CHECK  "2 + 1 + 2 + 1 = 6 squares!"
        longer: 'Gerðu löngu hliðina þrjá reiti!',   // CHECK  "make the long side three squares!"
        which: 'Þessi tala er lengdin!',             // CHECK  the hint: "this number is the length!" (he points at the forward 2 inside the Aftur)
      },
      done: 'Lengri kassi – lengri leið hringinn!',  // CHECK  "a longer box – a longer way round!"
      why: ['Leiðin í kringum formið heitir ummál.', 'Leggðu saman allar hliðarnar.'], // CHECK  "the way round a shape is called its perimeter" · "add up all the sides"
      word: 'ummál',                                // CHECK  "perimeter"
      b2: {
        steps: {
          longer: 'Þriggja reita langur og tveggja breiður!', // CHECK  band 2: "three squares long and two wide!"
          which: 'Þessi tala er breiddin!',          // CHECK  band 2's hint: "this number is the width!" (he points at the forward 1)
        },
      },
    },
    'c4-final': {
      title: 'Stór ferningur',                       // CHECK  "a big square" – the chapter's Lokaverk
      hook: 'Teiknaðu stóran ferning – sjálfur!',    // CHECK  "draw a big square – yourself!"
      ask: 'Hliðin er tveir reitir. Hve margir hringinn?', // CHECK  "the side is two squares. how many round?"
      choices: { n4: 'Fjórir', n6: 'Sex', n8: 'Átta' }, // CHECK  "four" · "six" · "eight"
      steps: {
        make: 'Bættu við beygju. Hver hlið er tveir!', // CHECK  "add a turn. each side is two!" (Hannes's Aftur 4 of forward 1 is laid)
        recipe: 'Keyrðu tvo reiti og beygðu – fjórum sinnum!', // CHECK  the hint: "drive two squares and turn – four times!"
      },
      done: 'Fjórar jafnlangar hliðar – ferningur!',  // CHECK  "four sides, all as long – a square!"
      why: ['Fjórum sinnum tveir reitir eru átta.', 'Aftur sparar kubba og vinnu!'], // CHECK  "four times two squares is eight" · "Aftur saves blocks and work!"
      word: 'ferningur',                            // CHECK  "a square"
      b2: {
        ask: 'Hliðin er þrír reitir. Hve margir hringinn?', // CHECK  band 2: "the side is three squares. how many round?"
        choices: { n8: 'Átta', n10: 'Tíu', n12: 'Tólf' }, // CHECK  band 2: "eight" · "ten" · "twelve"
        steps: {
          make: 'Hver hlið er þrír reitir. Notaðu Aftur!', // CHECK  band 2: "each side is three squares. use Aftur!"
          recipe: 'Keyrðu þrjá reiti og beygðu – fjórum sinnum!', // CHECK  band 2's hint: "drive three squares and turn – four times!"
        },
      },
    },
    'c7-drop': {
      title: 'Hvor lendir fyrst?',                   // CHECK  "which lands first?"
      hook: 'Þung stálkúla og létt frauðkúla.',      // CHECK  "a heavy steel ball and a light foam ball." (the drop tower: the same size)
      ask: 'Hvor kúlan lendir fyrst?',               // CHECK  "which ball lands first?"
      choices: { heavy: 'Þunga kúlan', light: 'Létta kúlan', together: 'Saman' }, // CHECK  "the heavy ball" · "the light ball" · "together"
      steps: { drop: 'Ýttu á takkann og sjáðu!' },   // CHECK  "press the button and watch!" (the drop button: the tower lifts them and lets go)
      done: 'Þær lentu saman!',                      // CHECK  "they landed together!"
      why: ['Þungt og létt falla jafn hratt.', 'Galíleó komst að þessu fyrir 400 árum.'], // CHECK  "heavy and light fall just as fast" · "Galileo found that out 400 years ago"
      word: 'þyngdarkraftur',                       // CHECK  "gravity"
    },
    'c7-worlds': {
      title: 'Fall á tunglinu',                      // CHECK  "falling on the Moon"
      hook: 'Sleppum kúlunum á þremur hnöttum!',    // CHECK  "let's drop the balls on three worlds!" (Earth, the Moon, Mars)
      ask: 'Hvar falla þær hægast?',                 // CHECK  "where do they fall slowest?"
      choices: { earth: 'Á jörðinni', moon: 'Á tunglinu', mars: 'Á Mars' }, // CHECK  "on Earth" · "on the Moon" · "on Mars"
      steps: {
        drop: 'Fyrst á jörðinni. Ýttu á takkann!',   // CHECK  "first on Earth. press the button!"
        again: 'Ýttu aftur á takkann!',              // CHECK  "press the button again!"
      },
      done: 'Á tunglinu féllu þær hægast!',          // CHECK  "on the Moon they fell slowest!"
      why: ['Tunglið togar minna en jörðin.', 'Þess vegna fellur allt hægar þar.'], // CHECK  "the Moon pulls less than Earth" · "that is why everything falls slower there"
      word: 'aðdráttarafl',                         // CHECK  "pull (gravitation)"
    },
    'c7-scale': {
      title: 'Vogin',                                // CHECK  "the scale"
      hook: 'Vélmennið þitt stendur á vog!',         // CHECK  "your robot stands on a scale!"
      ask: 'Hvað gerist á tunglinu?',                // CHECK  "what happens on the Moon?"
      choices: { heavier: 'Það þyngist', same: 'Alveg eins', lighter: 'Það léttist' }, // CHECK  "it gets heavier" · "just the same" · "it gets lighter"
      steps: {
        look: 'Sjáðu! Vogin vigtar vélmennið.',      // CHECK  "look! the scale weighs the robot." (Hannes points at the dial)
        moon: 'Ýttu á tunglið og sjáðu vogina!',     // CHECK  "press the Moon and watch the scale!"
        mars: 'Ýttu nú á Mars!',                     // CHECK  "now press Mars!"
      },
      done: 'Á tunglinu er það léttast!',            // CHECK  "on the Moon it is lightest!"
      why: ['Vélmennið er jafn stórt alls staðar.', 'En tunglið togar sexfalt minna í það.'], // CHECK  "the robot is the same size everywhere" · "but the Moon pulls six times less on it"
      word: 'þyngd',                                // CHECK  "weight"
    },
    'c7-jump': {
      title: 'Tunglstökk',                           // CHECK  "Moon jump"
      hook: 'Stökkpallurinn! Hvað stekkur það langt?', // CHECK  "the jump ramp! how far does it jump?"
      ask: 'Hvar stekkur það lengra?',               // CHECK  "where does it jump further?"
      choices: { earth: 'Á jörðinni', moon: 'Á tunglinu' }, // CHECK  "on Earth" · "on the Moon"
      steps: {
        jump: 'Keyrðu hratt upp pallinn!',           // CHECK  "drive fast up the ramp!" (the tape measures from the ramp's edge to where it lands)
        jump2: 'Stökktu nú á tunglinu!',             // CHECK  "now jump on the Moon!"
      },
      done: 'Á tunglinu flaug það miklu lengra!',    // CHECK  "on the Moon it flew much further!"
      why: ['Minna tog – miklu lengra stökk.', 'Geimfarar hoppuðu eins og boltar!'], // CHECK  "less pull – a much longer jump" · "astronauts hopped like balls!"
      word: 'stökk',                                // CHECK  "a jump"
    },
    'c7-brake': {
      title: 'Hemlunin',                             // CHECK  "the braking"
      hook: 'Hve langt rennur vélmennið þegar þú sleppir?', // CHECK  "how far does the robot slide when you let go?"
      ask: 'Hvar rennur það lengra?',                // CHECK  "where does it slide further?"
      choices: { earth: 'Á jörðinni', mars: 'Á Mars' }, // CHECK  "on Earth" · "on Mars"
      steps: {
        slide: 'Keyrðu hratt – slepptu við línuna!',  // CHECK  "drive fast – let go at the line!" (the tape measures from where he let go to where it stops)
        slide2: 'Nú á Mars – slepptu við línuna!',    // CHECK  "now on Mars – let go at the line!"
        line: 'Slepptu við línuna og bíddu! Byrjaðu aftur.', // CHECK  "let go at the line and wait! start again." (he let go far from the line, or pressed again while it slid)
      },
      done: 'Á Mars rann það miklu lengra!',         // CHECK  "on Mars it slid much further!"
      why: ['Minna tog – minna grip.', 'Þess vegna rann það lengra á Mars.'], // CHECK  "less pull – less grip" · "that's why it slid further on Mars" (the picture: the Moon robot slides into the wall)
      word: 'hemlun',                               // CHECK  "braking"
    },
    'c7-steady': {
      title: 'Stöðug lending',                       // CHECK  "a steady landing"
      hook: 'Skrítna vélmennið mitt fer til tunglsins!', // CHECK  "my weird robot goes to the Moon!" (a wheel on its head, two arms)
      ask: 'Hvernig lendir það?',                    // CHECK  "how does it land?"
      choices: { wheels: 'Á hjólunum', flip: 'Það veltur' }, // CHECK  "on its wheels" · "it tips over"
      steps: {
        jump: 'Keyrðu hratt yfir stökkpallinn!',     // CHECK  "drive fast over the jump ramp!"
        flipped: 'Það valt! Nú með lóð.',            // CHECK  "it tipped over! now with weights." (the first landing went over)
        wheeled: 'Á hjólunum! Nú með lóð.',          // CHECK  "on its wheels! now with weights." (the first landing was steady: the weights make it surer)
        weights: 'Settu lóð á hann – hvar sem er!',  // CHECK  "put weights on it – anywhere!" (Lóð on any free ring, then Prófa)
        back: 'Þungt aftast heldur honum stöðugum!', // CHECK  the hint after two tips: "heavy at the back keeps it steady!"
        jump2: 'Stökktu aftur á tunglinu!',          // CHECK  "jump again on the Moon!"
        over: 'Það valt! Lögum það betur.',          // CHECK  "it tipped over! let's fix it better." (back to the workshop by itself)
      },
      done: 'Með lóðum lenti það á hjólunum!',       // CHECK  "with weights it landed on its wheels!"
      why: ['Lóð neðst gera lendinguna stöðuga.', 'En þungt vélmenni er hægara.'], // CHECK  "weights low make the landing steady" · "but a heavy robot is slower"
      word: 'stöðugleiki',                          // CHECK  "steadiness"
    },
    'c5-tools': {
      title: 'Rétta verkfærið',                      // CHECK  "the right tool"
      hook: 'Hvaða verkfæri lyftir kassanum?',       // CHECK  "which tool lifts the crate?"
      ask: 'Hvort lyftir kassanum?',                 // CHECK  "which one lifts the crate?"
      choices: { claw: 'Klóin', gripper: 'Gripurinn' }, // CHECK  "the claw" · "the gripper"
      steps: {
        claw: 'Prófaðu klóna á kassann!',            // CHECK  "try the claw on the crate!"
        small: 'Klóin er of lítil fyrir kassann!',   // CHECK  "the claw is too small for the crate!"
        gripper: 'Ég setti Gripinn á. Prófaðu!',     // CHECK  "I put the Gripur on. test it!"
        lift: 'Gríptu kassann með Gripnum!',         // CHECK  "grab the crate with the Gripur!"
        empty: 'Kassinn kom ekki með. Aftur!',       // CHECK  "the crate didn't come along. again!"
      },
      done: 'Gripurinn lyfti kassanum!',             // CHECK  "the Gripur lifted the crate!"
      why: ['Hvert verkfæri hefur sitt verk.', 'Kló fyrir keilu, gripur fyrir kassa.'], // CHECK  "each tool has its job" · "a claw for a pin, a gripper for a crate"
      word: 'verkfæri',                             // CHECK  "a tool"
    },
    'c5-arm': {
      title: 'Stuttur eða langur?',                  // CHECK  "short or long?" (the arm)
      hook: 'Kraninn minn lyftir kassa!',            // CHECK  "my crane lifts a crate!" (Hannes's robot with a Gripur)
      ask: 'Hvor armurinn veltir vélmenninu?',       // CHECK  "which arm tips the robot over?"
      choices: { shortArm: 'Stuttur armur', longArm: 'Langur armur' }, // CHECK  "short arm" · "long arm" (the parts' names)
      steps: {
        lift: 'Gríptu kassann og lyftu!',            // CHECK  "grab the crate and lift!"
        held: 'Stutti armurinn ræður við hann!',     // CHECK  "the short arm can handle it!"
        long: 'Dragðu langa arminn á stutta arminn!', // CHECK  "drag the long arm onto the short arm!" (it takes its place, the Gripur stays on)
        again: 'Lyftu sama kassanum!',               // CHECK  "lift the same crate!"
        tipped: 'Úps! Langi armurinn velti honum.',  // CHECK  "oops! the long arm tipped it over."
      },
      done: 'Langt úti er þyngra að halda!',         // CHECK  "far out is heavier to hold!"
      why: ['Langt út er þyngra að halda.', 'Armurinn er vogarstöng.'], // CHECK  "far out is heavier to hold" · "the arm is a lever"
      word: 'vogarstöng',                           // CHECK  "a lever"
    },
    'c5-weight': {
      title: 'Mótvægið',                             // CHECK  "the counterweight"
      hook: 'Langi kraninn minn veltur alltaf!',     // CHECK  "my long crane always tips over!"
      ask: 'Hvar á lóðið að vera?',                  // CHECK  "where should the weight go?"
      choices: { atFront: 'Að framan', atBack: 'Að aftan' }, // CHECK  "at the front" · "at the back"
      steps: {
        lift: 'Lyftu kassanum – hvað gerist?',       // CHECK  "lift the crate – what happens?"
        tipped: 'Æ! Hann valt fram fyrir sig.',      // CHECK  "oh! it tipped forward onto its nose."
        weight: 'Settu lóð á. Svo Prófa!',           // CHECK  "put a weight on. then Prófa!" (two glowing rings: front and back)
        back: 'Prófaðu lóðið að aftan!',             // CHECK  the hint after two tips: "try the weight at the back!"
        again: 'Lyftu kassanum aftur!',              // CHECK  "lift the crate again!"
        again2: 'Hann valt aftur! Færðu lóðið.',     // CHECK  "it tipped again! move the weight." (back to the workshop by itself)
      },
      done: 'Lóðið að aftan heldur á móti!',         // CHECK  "the weight at the back holds against it!"
      why: ['Lóðið að aftan togar á móti kassanum.', 'Alvöru kranar eru með mótvægi.'], // CHECK  "the weight at the back pulls against the crate" · "real cranes have a counterweight"
      word: 'mótvægi',                              // CHECK  "a counterweight"
    },
    'c5-seesaw': {
      title: 'Vegasaltið',                           // CHECK  "the seesaw" (L35)
      hook: 'Prófum vegasaltið mitt!',               // CHECK  "let's try my seesaw!"
      ask: 'Hvað gerist þegar stoðirnar fara?',      // CHECK  "what happens when the supports go?"
      choices: {                                     // CHECK  band 1: the beam's three ways · the crates' number (accusative: how many crates?)
        leftDown: 'Vinstri niður', rightDown: 'Hægri niður', levelBeam: 'Það helst jafnt',
        n1: 'Einn', n2: 'Tvo', n3: 'Þrjá', n4: 'Fjóra',
      },
      steps: {
        out: 'Ýttu á „Stoðir burt!“',                // CHECK  "press 'supports away!'" (Hannes points at the big button)
        heavier: 'Þyngri hliðin fer niður!',         // CHECK  "the heavier side goes down!" (it tipped left: the side with more crates)
        level: 'Settu kassa hægra megin. Svo stoðir burt!', // CHECK  "put crates on the right side. then supports away!"
        near: 'Næstum! Prófaðu aftur.',              // CHECK  "almost! try again." (a try that tipped: the supports come back by themselves)
        same: 'Settu jafn marga kassa á sama sæti!', // CHECK  the hint after two tips: "put as many crates on the same seat!"
        place: 'Settu kassa á sæti 2. Svo stoðir burt!', // CHECK  band 2: "put crates on seat 2. then supports away!"
        try: 'Prófaðu tvo kassa á sæti 2!',          // CHECK  band 2's hint: "try two crates on seat 2!"
      },
      done: 'Jafnvægi! Vegasaltið stendur jafnt.',   // CHECK  "balance! the seesaw stands level."
      why: ['2 kassar á sæti 3 eru 6.', 'Sama tala báðum megin – jafnvægi!'], // CHECK  "2 crates on seat 3 are 6" · "the same number on both sides – balance!"
      word: 'jafnvægi',                              // CHECK  "balance"
      b2: {
        hook: 'Hjálpaðu mér að jafna vegasaltið!',   // CHECK  band 2: "help me level the seesaw!"
        ask: 'Hvað þarf marga kassa á sæti 2?',      // CHECK  "how many crates are needed on seat 2?"
        why: ['1 kassi á sæti 4 er 4.', '2 kassar á sæti 2 eru líka 4. Jafnvægi!'], // CHECK  "1 crate on seat 4 is 4" · "2 crates on seat 2 are 4 as well. balance!"
      },
      b3: {
        hook: 'Jöfnum vegasaltið aftur!',            // CHECK  band 3: "let's level the seesaw again!"
        ask: 'Hvað þarf marga kassa á sæti 6?',      // CHECK  "how many crates are needed on seat 6?"
        steps: {
          place: 'Settu kassa á sæti 6. Svo stoðir burt!', // CHECK  band 3: "put crates on seat 6. then supports away!"
          try: 'Prófaðu tvo kassa á sæti 6!',        // CHECK  band 3's hint: "try two crates on seat 6!"
        },
        why: ['3 kassar á sæti 4 eru 12.', '2 kassar á sæti 6 eru líka 12. Jafnvægi!'], // CHECK  "3 crates on seat 4 are 12" · "2 crates on seat 6 are 12 as well. balance!"
      },
    },
    'c5-stack': {
      title: 'Stöflum kössum',                       // CHECK  "let's stack crates" (L37 Staflarinn: the checker doesn't know that word)
      hook: 'Kraninn minn er með lyftigaffal!',      // CHECK  "my crane has a lifting fork!" (Kraninn: the Lyftigaffall on its arm)
      steps: {
        down: 'Lækkaðu gaffalinn!',                  // CHECK  "lower the fork!"
        scoop: 'Keyrðu undir kassann og lyftu!',     // CHECK  "drive under the crate and lift!" (the fork scoops it as it lifts)
        stack: 'Settu hann ofan á hinn kassann!',    // CHECK  "set it on top of the other crate!"
        fell: 'Ekki ofan á. Reyndu aftur!',          // CHECK  "not on top. try again!" (the crate lies on the floor: the fork down again)
        slow: 'Prófaðu snigilinn – hægt er nákvæmt!', // CHECK  the hint after two misses: "try the snail – slow is precise!" (Hannes points at the speed switch's snail)
      },
      done: 'Kassi ofan á kassa!',                   // CHECK  "a crate on top of a crate!"
      why: ['Hægar hreyfingar eru nákvæmar.', 'Hver kassi á miðjuna á þeim næsta.'], // CHECK  "slow moves are precise" · "each crate on the middle of the next"
      word: 'nákvæmni',                             // CHECK  "precision"
    },
    'c5-final': {
      title: 'Kassarnir í hringinn',                  // CHECK  "the crates into the ring" – the chapter's Lokaverk (L40 Kranaverkið: the checker doesn't know that word)
      hook: 'Komdu tveimur kössum í hringinn!',      // CHECK  "get two crates into the ring!" (the ring in the taped loop)
      steps: {
        build: 'Breyttu krananum ef þú vilt. Prófa!', // CHECK  "change the crane if you like. Prófa!" (any part of the chapter, any ring)
        move: 'Lyftu eða ýttu kössunum í hringinn!', // CHECK  "lift or push the crates into the ring!"
      },
      done: 'Báðir kassarnir í hringnum!',           // CHECK  "both crates in the ring!"
      why: ['Armur, mótvægi og grip gera krana.', 'Þú smíðaðir alvöru krana!'], // CHECK  "arm, counterweight and grip make a crane" · "you built a real crane!"
      word: 'krani',                                // CHECK  "a crane"
    },
    'c6-first': {
      title: 'Fyrsta kastið',                        // CHECK  "the first throw"
      hook: 'Vélmennið mitt kastar bolta!',          // CHECK  "my robot throws a ball!" (Hannes's robot with a Kastari, on the start pad)
      ask: 'Hvernig flýgur boltinn?',                // CHECK  "how does the ball fly?"
      choices: { straight: 'Beint áfram', arc: 'Í boga' }, // CHECK  "straight ahead" · "in an arc"
      steps: {
        throw: 'Ýttu á kasttakkann!',                // CHECK  "press the throw button!"
        arc: 'Sjáðu punktana! Hann flaug í boga.',   // CHECK  "look at the dots! it flew in an arc." (the trail of glowing dots)
        again: 'Nýr bolti! Kastaðu aftur.',          // CHECK  "a new ball! throw again." (the ball beside the robot hopped into the cup)
      },
      done: 'Boltinn flýgur alltaf í boga!',         // CHECK  "the ball always flies in an arc!"
      why: ['Boltinn flýgur áfram …', '… og jörðin togar hann niður.'], // CHECK  "the ball flies forward …" · "… and the Earth pulls it down."
      word: 'þyngdarafl',                           // CHECK  "gravity"
    },
    'c6-power': {
      title: 'Eldingarpakkinn',                      // CHECK  "the lightning pack" (neutral: the title doesn't give the answer away)
      hook: 'Tvær rafhlöður – hvor kastar lengra?',  // CHECK  "two batteries – which throws further?"
      ask: 'Hvor kastar lengra?',                    // CHECK  "which one throws further?"
      choices: { strong: 'Eldingarpakkinn', plain: 'Rafhlöðuboxið' }, // CHECK  "the lightning pack" · "the battery box"
      steps: {
        throw: 'Kastaðu með eldingarpakkanum!',      // CHECK  "throw with the lightning pack!"
        far: 'Vá, langt! Munum hvar hann lenti.',    // CHECK  "wow, far! let's remember where it landed." (its dots stay, faintly)
        swap: 'Dragðu rafhlöðuboxið á eldingarpakkann!', // CHECK  "drag the battery box onto the lightning pack!" (it takes its place, its wires stay)
        again: 'Kastaðu aftur og berðu saman!',      // CHECK  "throw again and compare!"
      },
      done: 'Meiri kraftur – lengra kast!',          // CHECK  "more power – a longer throw!"
      why: ['Meiri orka gerir boltann hraðari.', 'Sterkari rafhlaða, lengra kast!'], // CHECK  "more energy makes the ball faster" · "a stronger battery, a longer throw!" (the 'long drive on the pack runs hot' is Orka's lesson, c9-hot – not said here)
      word: 'hraði',                                // CHECK  "speed"
    },
    'c6-aim': {
      title: 'Hittu hringinn',                       // CHECK  "hit the ring"
      hook: 'Hittu hringinn með boltanum!',          // CHECK  "hit the ring with the ball!" (the ring in the taped loop)
      ask: 'Hvar lendir boltinn?',                   // CHECK  "where does the ball land?"
      choices: { short: 'Á undan hringnum', in: 'Í hringnum', long: 'Fyrir aftan hringinn' }, // CHECK  "before the ring" · "in the ring" · "behind the ring"
      steps: {
        throw: 'Kastaðu héðan!',                     // CHECK  "throw from here!"
        short: 'Of stutt! Sjáðu hvar hann lenti.',   // CHECK  "too short! see where it landed." (its dots stay)
        reload: 'Byrjaðu aftur – þá kemur nýr bolti!', // CHECK  "start again – then a new ball comes!"
        nearer: 'Keyrðu nær hringnum. Kastaðu svo!', // CHECK  "drive nearer the ring. then throw!"
        missed: 'Næstum! Byrjaðu aftur.',            // CHECK  "almost! start again." (a ball he threw came down outside the ring)
      },
      done: 'Beint í hringinn! Þú mældir fyrst.',    // CHECK  "right into the ring! you measured first."
      why: ['Fyrsta kastið sýndi hve langt boltinn fer.', 'Svona skipuleggja verkfræðingar.'], // CHECK  "the first throw showed how far the ball goes" · "that's how engineers plan"
      word: 'mæling',                               // CHECK  "a measurement"
      b2: {                                         // band 2: the ring is off to one side
        steps: {
          short: 'Fram hjá hringnum! Sjáðu hvar hann lenti.', // CHECK  "past the ring! see where it landed." (the ball came down beside it, not only short of it)
          nearer: 'Snúðu að hringnum, keyrðu nær. Kastaðu!', // CHECK  "turn to the ring, drive nearer. throw!"
        },
      },
    },
    'c6-pins': {
      title: 'Keilukast',                            // CHECK  "pin throw"
      hook: 'Hendum bolta í keilurnar!',             // CHECK  "let's throw a ball at the pins!" (from the head of the lane)
      ask: 'Hvað falla margar keilur?',              // CHECK  "how many pins fall?"
      choices: { n1: 'Ein', n3: 'Nokkrar', n6: 'Margar' }, // CHECK  "one" · "a few" · "many"
      steps: {
        throw: 'Kastaðu í keilurnar!',               // CHECK  "throw at the pins!"
        fell: 'Sjáðu! Keilur fella aðrar keilur!',   // CHECK  "look! pins knock down other pins!" (the ball landed among them)
        reload: 'Byrjaðu aftur – þá kemur nýr bolti!', // CHECK  "start again – then a new ball comes!"
        aim: 'Miðaðu sjálfur! Kastaðu svo!',        // CHECK  "aim yourself! then throw!" (he may turn and drive first)
      },
      done: 'Hraður bolti fellir keilur!',           // CHECK  "a fast ball knocks pins down!"
      why: ['Boltinn gefur keilu hreyfinguna sína.', 'Keilurnar fella svo hver aðra.'], // CHECK  "the ball gives a pin its motion" · "the pins then knock each other down"
      word: 'skriðþungi',                           // CHECK  "momentum"
    },
    'c6-wall': {
      title: 'Veggurinn',                            // CHECK  "the wall"
      hook: 'Smíðum kastara og hittum hringinn!',    // CHECK  "let's build a thrower and hit the ring!" (a wall of crates stands before it)
      ask: 'Kemst boltinn yfir vegginn?',            // CHECK  "does the ball get over the wall?"
      choices: { over: 'Já, yfir hann', bump: 'Nei, í vegginn' }, // CHECK  "yes, over it" · "no, into the wall"
      steps: {
        add: 'Settu Kastara ofan á hausinn!',        // CHECK  "put a Kastari on top of the head!" (the part's name)
        throw: 'Kastaðu! Hvert fer boltinn?',        // CHECK  "throw! where does the ball go?" (from where he starts: the guess)
        flew: 'Boltinn fór yfir en lenti of stutt.', // CHECK  "the ball went over but landed too short." (its arc clears the wall, short of the ring)
        reload: 'Byrjaðu aftur – þá kemur nýr bolti!', // CHECK  "start again – then a new ball comes!"
        over: 'Keyrðu nær. Kastaðu í hringinn!',     // CHECK  "drive nearer. throw into the ring!"
        missed: 'Næstum! Byrjaðu aftur.',            // CHECK  "almost! start again."
      },
      done: 'Boltinn fór yfir vegginn og í hringinn!', // CHECK  "the ball went over the wall and into the ring!"
      why: ['Boginn lyftir boltanum yfir vegginn.', 'Svo togar jörðin hann niður í hringinn.'], // CHECK  "the arc lifts the ball over the wall" · "then the Earth pulls it down into the ring"
      word: 'bogi',                                 // CHECK  "an arc"
    },
    'c9-path': {
      title: 'Rafmagnsleiðin',                       // CHECK  "the power path"
      hook: 'Rafmagnið fer eftir snúrunum!',         // CHECK  "the electricity goes along the cables!"
      ask: 'Hvað stoppar ef snúra hjólanna fer?',    // CHECK  "what stops if the wheels' cable comes out?"
      choices: { allStop: 'Allt stoppar', armGoes: 'Armurinn virkar enn' }, // CHECK  "everything stops" · "the arm still works"
      steps: {
        pull: 'Taktu snúru hjólanna úr!',            // CHECK  "pull the wheels' cable out!" (Hannes points at its plug ring)
        lift: 'Lyftu nú arminum!',                   // CHECK  "now lift the arm!"
        still: 'Armurinn virkar! Hann á sína snúru.', // CHECK  "the arm works! it has its own cable."
        plug: 'Settu snúruna aftur í!',              // CHECK  "put the cable back in!"
        drive: 'Keyrðu nú af stað!',                 // CHECK  "now drive off!"
      },
      done: 'Hver hlutur þarf sína leið!',           // CHECK  "every part needs its own path!"
      why: ['Rafmagnið þarf leið alla leið.', 'Engin snúra – ekkert rafmagn.'], // CHECK  "the electricity needs a path all the way" · "no cable – no electricity"
      word: 'rafrás',                               // CHECK  "a circuit"
    },
    'c9-hot': {
      title: 'Sterkasta rafhlaðan',                  // CHECK  "the strongest battery" (neutral: the title doesn't give the answer away)
      hook: 'Eldingarpakkinn er sá sterkasti!',      // CHECK  "the lightning pack is the strongest!"
      ask: 'Hvað gerist með svona sterkt rafmagn?',  // CHECK  "what happens with such strong power?"
      choices: { better: 'Hann verður betri', hot: 'Hann ofhitnar' }, // CHECK  "it gets better" · "it overheats"
      steps: {
        drive: 'Keyrðu af stað!',                    // CHECK  "drive off!"
        hot: 'Heitt! Of sterkt fyrir hjólin.',       // CHECK  "hot! too strong for the wheels." (after it ran hot and stopped to cool)
        swap: 'Dragðu rafhlöðuboxið á eldingarpakkann!', // CHECK  "drag the battery box onto the lightning pack!" (it takes its place, its wires stay)
        again: 'Keyrðu nú lengi!',                   // CHECK  "now drive for a long time!"
      },
      done: 'Jafn sterkt rafmagn – ekkert hitnar!',  // CHECK  "power just as strong – nothing gets hot!"
      why: ['Of sterkt rafmagn hitar hlutinn.', 'Stutt kast þolir það – langur akstur ekki.'], // CHECK  "too strong power heats the part" · "a short throw can take it – a long drive can't" (back to the Kastari on the pack: a short burst is turbo, a long drive runs hot)
      word: 'spenna',                               // CHECK  "voltage"
    },
    'c9-many': {
      title: 'Fleiri hjól?',                         // CHECK  "more wheels?" (a question: the title doesn't give the answer away)
      hook: 'Fleiri hjól – hraðari bíll?',           // CHECK  "more wheels – a faster car?"
      ask: 'Hvernig keyrir hann með fleiri hjól?',   // CHECK  "how does it drive with more wheels?"
      choices: { faster: 'Hraðar', slower: 'Hægar' }, // CHECK  "faster" · "slower"
      steps: {
        add: 'Settu tvö hjól ofan á bílinn!',        // CHECK  "put two wheels on top of the car!"
        spin: 'Þau snúast og drekka rafmagn!',       // CHECK  "they spin and drink power!" (the roof wheels turn in the air: they use power all the same)
        drive: 'Keyrðu af stað!',                    // CHECK  "drive off!"
        slow: 'Úff! Allir drekka úr sömu rafhlöðu.', // CHECK  "oof! everyone drinks from the same battery." (it sagged)
        wire: 'Hér er önnur rafhlaða. Tengdu hana!', // CHECK  "here is another battery. connect it!" (Hannes has put it on; he lays the wire)
        again: 'Keyrðu aftur!',                      // CHECK  "drive again!"
      },
      done: 'Tvær rafhlöður – nóg fyrir alla!',      // CHECK  "two batteries – enough for everyone!"
      why: ['Hver rafhlaða ræður við visst mikið.', 'Of margir í einu – allt hægist.'], // CHECK  "each battery can manage only so much" · "too many at once – everything slows"
      word: 'afl',                                  // CHECK  "power (capacity)"
    },
    'c9-sun': {
      title: 'Sólarsellan',                          // CHECK  "the solar cell"
      hook: 'Sólarbíllinn minn keyrir á ljósi!',     // CHECK  "my solar car runs on light!"
      ask: 'Hvað gerist í skugganum?',               // CHECK  "what happens in the shade?"
      choices: { goes: 'Hann keyrir áfram', crawls: 'Hann hægir á sér' }, // CHECK  "it keeps driving" · "it slows down"
      steps: {
        drive: 'Keyrðu í gegnum skuggann!',          // CHECK  "drive through the shade!" (Hannes points at it)
        crawled: 'Hann skreið! Ekkert ljós í skugga.', // CHECK  "it crawled! no light in the shade."
        add: 'Settu rafhlöðubox á bílinn!',         // CHECK  "put a battery box on the car!" (any free ring)
        wire: 'Tengdu rafhlöðuna við hjólin!',       // CHECK  "connect the battery to the wheels!"
        cross: 'Keyrðu aftur í gegnum skuggann!',    // CHECK  "drive through the shade again!"
        crawl: 'Hann skreið enn! Prófaðu aftur.',    // CHECK  "it still crawled! try again."
      },
      done: 'Rafhlaðan hjálpaði í skugganum!',       // CHECK  "the battery helped in the shade!"
      why: ['Sólarsellan breytir ljósi í rafmagn.', 'Í skugga hvílist hún – rafhlaðan hjálpar.'], // CHECK  "the solar cell turns light into electricity" · "in the shade it rests – the battery helps"
      word: 'sólarorka',                            // CHECK  "solar energy"
    },
    'c9-hill': {
      title: 'Hærra upp, lengra',                    // CHECK  "higher up, further"
      hook: 'Bíllinn rúllar niður brekkuna!',        // CHECK  "the cart rolls down the hill!"
      ask: 'Rúllar hann lengra af hærra merki?',     // CHECK  "does it roll further from a higher mark?"
      choices: { further: 'Lengra', equal: 'Jafnlangt' }, // CHECK  "further" · "just as far"
      steps: {
        low: 'Settu bílinn á neðsta merkið!',       // CHECK  "put the cart on the lowest mark!" (Hannes points at the mark)
        high: 'Nú á efsta merkið!',                  // CHECK  "now on the top mark!"
        mid: 'Og nú á miðjumerkið!',                 // CHECK  "and now on the middle mark!"
        let: 'Slepptu honum!',                       // CHECK  "let go of it!" (Hannes points at the let-go button)
        lowDone: 'Svona langt! Prófum hærra.',       // CHECK  "this far! let's try higher." (after the first roll)
        highDone: 'Miklu lengra! Nú miðjuna.',       // CHECK  "much further! now the middle." (after the top mark's roll)
      },
      done: 'Af hærra merki rúllar hann lengra!',    // CHECK  "from a higher mark it rolls further!"
      why: ['Hæðin geymir orku.', 'Niðri verður hún að hraða.'], // CHECK  "the height stores energy" · "down below it turns into speed"
      word: 'hæðarorka',                            // CHECK  "height energy"
    },
    'c10-stack': {
      title: 'Kassastöflun',                         // CHECK  "crate stacking" (LEARNING's Sjálfvirki staflarinn: 'staflari' isn't in BÍN)
      hook: 'Lyftarinn minn staflar kössum!',        // CHECK  "my forklift stacks crates!" (Hannes's robot with the Lyftigaffall)
      ask: 'Hvar endar kassinn?',                    // CHECK  "where does the crate end up?"
      choices: { stack: 'Ofan á hinum', up: 'Uppi í loftinu' }, // CHECK  "on top of the other one" · "up in the air"
      steps: {
        watch: 'Keyrðu forritið mitt!',              // CHECK  "run my program!"
        forgot: 'Úps! Ég gleymdi síðasta kubbnum.',  // CHECK  "oops! I forgot the last block."
        fix: 'Settu arm niður aftast!',              // CHECK  "put arm-down at the end!" (Hannes points at the arm block)
        end: 'Settu hann hér á eftir!',              // CHECK  the hint: "put it after this one!" (he points at the last block)
      },
      done: 'Staflað! Röðin skiptir öllu.',          // CHECK  "stacked! the order is everything."
      why: ['Grípa, lyfta, aka, leggja niður.', 'Röðin skiptir öllu.'], // CHECK  "grab, lift, drive, put down" · "the order is everything"
      word: 'röð',                                  // CHECK  "order (sequence)"
      b2: {
        steps: {
          fix: 'Það vantar tvo kubba!',              // CHECK  band 2: "two blocks are missing!"
          end: 'Fyrst áfram, svo arm niður!',        // CHECK  band 2's hint: "first forward, then arm down!"
        },
      },
    },
    'c10-courier': {
      title: 'Sendillinn',                           // CHECK  "the courier"
      hook: 'Þú ert sendill í dag!',                 // CHECK  "you are a courier today!" (three coloured squares glow on the grid)
      ask: 'Á hvaða reit fer vélmennið?',            // CHECK  "which square does the robot go to?" (Hannes's program)
      choices: { red: 'Rauða', green: 'Græna', blue: 'Bláa' }, // CHECK  "the red (one)" · "the green" · "the blue" (each card shows its colour)
      steps: {
        watch: 'Keyrðu forritið mitt!',              // CHECK  "run my program!"
        first: 'Fyrsti pakkinn er kominn!',          // CHECK  "the first parcel has arrived!" (it popped up over the blue square)
        one: 'Farðu með pakka á rauða reitinn!',     // CHECK  "take a parcel to the red square!" (an empty row: he writes it)
        count: 'Teldu reitina upp að rauða!',        // CHECK  the hint: "count the squares up to the red one!"
        got: 'Pakkinn er kominn!',                   // CHECK  "the parcel has arrived!"
        two: 'Nú á græna reitinn!',                  // CHECK  "now to the green square!" (round a corner)
        turn: 'Áfram, beygðu til vinstri, áfram!',   // CHECK  the hint: "forward, turn left, forward!"
      },
      done: 'Allir pakkarnir eru komnir!',           // CHECK  "all the parcels have arrived!"
      why: ['Hver reitur á sitt nafn.', 'Fyrst stafurinn, svo talan.'], // CHECK  "every square has its name" · "first the letter, then the number" (the column and the row light and cross)
      word: 'hnit',                                 // CHECK  "coordinates"
      b2: {
        hook: 'Hver reitur á sitt nafn!',            // CHECK  band 2: "every square has its name!" (letters and numbers round the grid)
        choices: { G4: 'G4', C4: 'C4', E6: 'E6' },   //        band 2: the squares' names (a letter, then a number)
        steps: {
          first: 'C4 er hér! Pakkinn er kominn.',    // CHECK  band 2: "C4 is here! the parcel has arrived."
          one: 'Farðu með pakka á G3!',              // CHECK  band 2: "take a parcel to G3!" (its column and row light up)
          two: 'Nú á D7!',                           // CHECK  band 2: "now to D7!"
          name: 'Fyrst stafurinn, svo talan.',       // CHECK  band 2's hint: "first the letter, then the number."
        },
      },
    },
    'c10-mars': {
      title: 'Marsstilling',                         // CHECK  "Mars mode"
      hook: 'Vélmennið okkar er á Mars!',            // CHECK  "our robot is on Mars!"
      ask: 'Hvenær fer það af stað?',                // CHECK  "when does it start?" (after he presses ▶)
      choices: { now: 'Strax', later: 'Aðeins seinna' }, // CHECK  "at once" · "a bit later"
      steps: {
        send: 'Sendu forritið til Mars!',            // CHECK  "send the program to Mars!" (Hannes points at ▶)
        late: 'Merkið var lengi á leiðinni!',        // CHECK  "the signal took a long time to get there!"
        plan: 'Komdu því á stjörnuna!',              // CHECK  "get it to the star!"
        turn: 'Beygðu til vinstri, svo áfram!',      // CHECK  the hint: "turn left, then forward!"
      },
      done: 'Lent á stjörnunni á Mars!',             // CHECK  "landed on the star on Mars!"
      why: ['Merkið er margar mínútur til Mars.', 'Þess vegna sendum við allt forritið í einu.'], // CHECK  "the signal takes many minutes to Mars" · "that's why we send the whole program at once"
      word: 'Marsjeppi',                            // CHECK  "Mars rover"
      b2: {
        steps: {
          plan: 'Farðu fram hjá steininum!',         // CHECK  band 2: "go past the rock!" (a crate straight ahead)
          turn: 'Vinstri, áfram, hægri, áfram!',     // CHECK  band 2's hint: "left, forward, right, forward!"
        },
      },
    },
    'c10-share': {
      title: 'Deilum boltunum',                      // CHECK  "let's share the balls"
      hook: 'Skiptum boltunum jafnt í körfurnar!',   // CHECK  "let's share the balls equally into the bins!"
      ask: 'Hvað fær hver karfa marga bolta?',       // CHECK  "how many balls does each bin get?"
      choices: { n2: 'Tvo', n3: 'Þrjá', n4: 'Fjóra' }, // CHECK  "two" · "three" · "four" (accusative: balls to each bin)
      steps: {
        share: 'Kastaðu jafn mörgum í hverja körfu!', // CHECK  "throw the same number into each bin!" (Hannes points at the throw button)
        each: 'Settu þrjá bolta í hvora körfu!',        // CHECK  the hint: "put three balls in each bin!"
      },
      done: 'Jafnt í öllum körfum! Það er deiling!', // CHECK  "the same in every bin! that is sharing (division)!"
      why: ['Skiptum 6 boltum í 2 körfur…', '…3 í hverja. Það er deiling!'], // CHECK  "let's share 6 balls into 2 bins…" · "…3 in each. that is division!"
      word: 'deiling',                              // CHECK  "division (sharing equally)"
      b2: {                                         // band 2: twelve balls, three bins
        hook: 'Skiptum tólf boltum í þrjár körfur!', // CHECK  band 2: "let's share twelve balls into three bins!"
        steps: { each: 'Settu fjóra bolta í hverja körfu!' }, // CHECK  band 2's hint: "four balls in each bin!"
        why: ['Skiptum 12 boltum í 3 körfur…', '…4 í hverja. Það er deiling!'], // CHECK  "let's share 12 balls into 3 bins…" · "…4 in each. that is division!"
      },
    },
    'c10-dance': {
      title: 'Danssmiðjan',                          // CHECK  "the dance workshop"
      hook: 'Búum til dans sem endar heima!',        // CHECK  "let's make a dance that ends at home!"
      ask: 'Hvert snýr vélmennið í lokin?',          // CHECK  "which way does the robot face at the end?"
      choices: { front: 'Eins og í byrjun', back: 'Öfugt' }, // CHECK  "as at the start" · "the other way round"
      steps: {
        watch: 'Horfðu á dansinn minn!',             // CHECK  "watch my dance!"
        whole: 'Tveir hálfhringir eru heill hringur!', // CHECK  "two half turns are a whole turn!"
        make: 'Búðu til dans með Aftur!',            // CHECK  "make a dance with Aftur (the repeat block)!"
        away: 'Hann snýr ekki fram. Prófaðu aftur!', // CHECK  "it isn't facing the front. try again!" (a dance that ended facing another way)
        back: 'Fjórar beygjur sömu leið – heill hringur!', // CHECK  the hint: "four turns the same way – a whole turn!"
      },
      done: 'Dansinn endar þar sem hann byrjaði!',   // CHECK  "the dance ends where it began!"
      why: ['Tveir hálfhringir eru heill hringur.', 'Þá snýr vélmennið eins og í byrjun.'], // CHECK  "two half turns are a whole turn" · "then the robot faces as at the start" (Hannes's dance he watched)
      word: 'snúningur',                            // CHECK  "a turn (rotation)"
      b2: {
        steps: {
          whole: 'Fjórir fjórðungar eru heill hringur!', // CHECK  band 2: "four quarters are a whole turn!"
        },
        why: ['Fjórir fjórðungar eru heill hringur.', 'Þá snýr vélmennið eins og í byrjun.'], // CHECK  band 2: "four quarters are a whole turn" · "then the robot faces as at the start"
      },
    },
    'c10-final': {
      title: 'Lokaverkið mikla',                     // CHECK  "the big final job" – the chapter's Lokaverk
      hook: 'Stórt verk: settu kassann ofan á hinn!', // CHECK  "a big job: put the crate on top of the other one!"
      steps: {
        lift: 'Fyrst: lyftu kassanum!',              // CHECK  "first: lift the crate!" (an empty row: he writes it)
        scoop: 'Arm niður, áfram, svo arm fram!',    // CHECK  the hint: "arm down, forward, then arm forward!"
        carry: 'Nú: keyrðu og leggðu hann ofan á!',  // CHECK  "now: drive and put it on top!"
        down: 'Síðast: arm niður!',                  // CHECK  the hint: "last: arm down!"
      },
      done: 'Þú kláraðir stóra verkið!',             // CHECK  "you finished the big job!"
      why: ['Stórt verk er mörg lítil skref.', 'Þú kunnir þau öll!'], // CHECK  "a big job is many small steps" · "you knew them all!"
      word: 'verkfræðingur',                        // CHECK  "engineer"
      b2: {
        hook: 'Veggur fyrir! Farðu fram hjá honum.', // CHECK  band 2: "a wall in the way! go round it."
        steps: {
          carry: 'Farðu fram hjá veggnum með kassann!', // CHECK  band 2: "go past the wall with the crate!"
          round: 'Vinstri, áfram, hægri, áfram!',    // CHECK  band 2's hint: "left, forward, right, forward!"
        },
      },
    },
    'c8-turn': {
      title: 'Einn hringur',                         // CHECK  "one turn"
      hook: 'Hve langt fer hjól á einum hring?',     // CHECK  "how far does a wheel go in one turn?"
      ask: 'Hvort fer lengra á einum hring?',        // CHECK  "which goes further in one turn?"
      choices: { wSmall: 'Litla hjólið', wBig: 'Stóra hjólið', wSame: 'Jafn langt' }, // CHECK  "the small wheel" · "the big wheel" · "just as far"
      steps: {
        roll: 'Ýttu á ▶ – einn hringur!',            // CHECK  "press ▶ – one turn!" (Hannes's program turns the wheel exactly once)
        sq2: 'Einn hringur: tveir reitir!',          // CHECK  "one turn: two squares!" (what the tape showed for the small wheels)
        swap: 'Settu stór hjól á bílinn!',           // CHECK  "put big wheels on the car!" (he drops the Stórhjól onto the wheels: a pair at a time)
        roll2: 'Aftur einn hringur – ýttu á ▶!',     // CHECK  "one turn again – press ▶!"
      },
      done: 'Stórt hjól fer lengra á hverjum hring!', // CHECK  "a big wheel goes further in every turn!"
      why: ['Hjólið leggur brúnina á gólfið.', 'Einn hringur er rúmlega 3 breiddir.'], // CHECK  "the wheel lays its rim on the floor" · "one turn is a little over 3 widths"
      word: 'ummál',                                 // CHECK  "circumference"
      b2: {
        ask: 'Hvað fer litla hjólið marga reiti?',   // CHECK  band 2: "how many squares does the small wheel go?"
        choices: { n1: '1 reitur', n2: '2 reitir', n3: '3 reitir' }, // CHECK  "1 square" · "2 squares" · "3 squares"
      },
    },
    'c8-race': {
      title: 'Stórt eða lítið?',                     // CHECK  "big or small?"
      hook: 'Kappakstur! Hvor bíllinn vinnur?',      // CHECK  "a race! which car wins?"
      ask: 'Hvor bíllinn kemur fyrst í mark?',       // CHECK  "which car comes first to the finish?"
      choices: { rSmall: 'Litlu hjólin', rBig: 'Stóru hjólin', rSame: 'Jafnt' }, // CHECK  "the small wheels" · "the big wheels" · "a tie"
      steps: {
        go: 'Haltu inni – keyrðu í mark!',           // CHECK  "hold it down – drive to the finish!" (Hannes's car starts when his does)
        hold: 'Haltu inni alla leið! Aftur.',        // CHECK  "hold it down all the way! again." (he let go short of the line while Hannes's car got there: start again)
      },
      done: 'Stóru hjólin vinna langt kapp!',        // CHECK  "the big wheels win a long race!"
      results: {
        rSmall: 'Litlu hjólin unnu í þetta sinn!',   // CHECK  "the small wheels won this time!"
        rSame: 'Jafnt! Stóru hjólin náðu þeim.',     // CHECK  "a tie! the big wheels caught up."
      },
      why: ['Stórt hjól er seint af stað…', '…en hraðara á endanum.'], // CHECK  "a big wheel is slow to start…" · "…but faster in the end"
      word: 'hraði',                                 // CHECK  "speed"
    },
    'c8-mirror': {
      title: 'Spegilvélmennið',                      // CHECK  "the mirror robot"
      hook: 'Skakka vélmennið mitt! Hvert fer það?', // CHECK  "my lopsided robot! where does it go?"
      ask: 'Hvert ekur hann?',                       // CHECK  "where does it drive?"
      choices: { lineAhead: 'Beint áfram', curveLeft: 'Til vinstri', curveRight: 'Til hægri' }, // CHECK  "straight ahead" · "to the left" · "to the right"
      steps: {
        drive: 'Haltu inni – keyrðu langt!',         // CHECK  "hold it down – drive far!"
        far: 'Keyrðu lengra!',                       // CHECK  "drive further!" (he stopped too soon to tell)
        veerLeft: 'Hann beygði til vinstri!',        // CHECK  "it turned to the left!"
        veerRight: 'Hann beygði til hægri!',         // CHECK  "it turned to the right!"
        veerNone: 'Hann fór beint áfram!',           // CHECK  "it went straight ahead!"
        off: 'Taktu litla hjólið af!',               // CHECK  "take the small wheel off!"
        mirror: 'Speglaðu stóra hjólið!',            // CHECK  "mirror the big wheel!"
        drive2: 'Keyrðu nú langt!',                  // CHECK  "now drive far!"
        still: 'Enn skakkt! Prófaðu aftur.',         // CHECK  "still crooked! try again."
      },
      done: 'Eins báðum megin – beint áfram!',       // CHECK  "the same on both sides – straight ahead!"
      why: ['Eins báðum megin = beint áfram.', 'Skakkt vélmenni ekur í boga.'], // CHECK  "the same on both sides = straight ahead" · "a lopsided robot drives in an arc"
      word: 'samhverfa',                             // CHECK  "symmetry"
    },
    'c8-snail': {
      title: 'Sniglakeppnin',                        // CHECK  "the snail race"
      hook: 'Í dag vinnur sá hægasti!',              // CHECK  "today the slowest wins!"
      ask: 'Hvað hægir mest á honum?',               // CHECK  "what slows it down most?"
      choices: { smallWheels: 'Lítil hjól', snailSwitch: 'Snigillinn', manyBatteries: 'Margar rafhlöður' }, // CHECK  "small wheels" · "the snail" (the speed switch) · "many batteries"
      steps: {
        try: 'Breyttu bílnum – svo Prófa!',           // CHECK  "change the car – then Prófa!" (the swap of the wheels, more batteries)
        cross: 'Hægt yfir línuna – ekki stoppa!',    // CHECK  "slowly over the line – don't stop!"
        quick: 'Of fljótur! Reyndu aftur.',          // CHECK  "too quick! try again."
        stopped: 'Stoppaðu ekki! Aftur.',            // CHECK  "don't stop! again." (it stood still on the way: start again)
        snail: 'Ýttu á snigilinn!',                  // CHECK  "press the snail!" (the hint after two misses)
      },
      done: 'Snigillinn er hægastur!',               // CHECK  "the snail is the slowest!"
      why: ['Snigillinn hægir á hjólunum.', 'Fleiri rafhlöður hægja ekkert á.'], // CHECK  "the snail slows the wheels" · "more batteries don't slow it at all"
      word: 'snigill',                               // CHECK  "snail"
    },
    'c8-speed': {
      title: 'Hraðamælirinn',                        // CHECK  "the speedometer"
      hook: 'Mælum hve lengi hvort tekur!',  // CHECK  "let's measure how long each takes!" (the hare, then the snail)
      ask: 'Hve margar sekúndur tekur snigillinn?',   // CHECK  "how many seconds does the snail take?"
      choices: { n2: '2 sekúndur', n4: '4 sekúndur', n8: '8 sekúndur' }, // CHECK  "2 seconds" · "4 seconds" · "8 seconds"
      steps: {
        hareRun: 'Keyrðu hratt í mark!',             // CHECK  "drive fast to the finish!"
        hare2: 'Hérinn: tvær sekúndur!',             // CHECK  "the hare: two seconds!"
        snail: 'Ýttu á snigilinn!',                  // CHECK  "press the snail!"
        run: 'Nú hægt í mark!',                      // CHECK  "now slowly to the finish!"
        notSnail: 'Ýttu á snigilinn og reyndu aftur.', // CHECK  "press the snail and try again." (it was driven on the hare)
      },
      done: 'Snigillinn tekur tvöfalt lengri tíma!', // CHECK  "the snail takes twice as long!"
      why: ['Hægari hraði tekur lengri tíma.', 'Hraði er reitir á hverri sekúndu.'], // CHECK  "a slower speed takes longer" · "speed is squares every second"
      word: 'hraði',                                 // CHECK  "speed"
      b2: {
        hook: 'Hve marga reiti fer snigillinn?',     // CHECK  band 2: "how many squares does the snail go?"
        ask: 'Hve marga reiti á hverri sekúndu?',    // CHECK  band 2: "how many squares in every second?"
        choices: { n2: '2 reitir', n3: '3 reitir', n4: '4 reitir' }, // CHECK  "2 squares" · "3 squares" · "4 squares"
        done: 'Snigillinn fer 3 reiti á sekúndu!',    // CHECK  "the snail goes 3 squares a second!"
        why: ['Hraði er reitir á hverri sekúndu.', '3 reitir á 1 sekúndu eru 3 á sek.'], // CHECK  "speed is squares every second" · "3 squares in 1 second is 3 a sec"
      },
      b3: {
        hook: 'Skiptum reitunum á sekúndurnar!',     // CHECK  band 3: "let's share the squares over the seconds!"
        ask: 'Hve marga reiti á hverri sekúndu?',    // CHECK  "how many squares in every second?"
        choices: { n2: '2 reitir', n3: '3 reitir', n4: '4 reitir' }, // CHECK  "2 squares" · "3 squares" · "4 squares"
        done: 'Snigillinn fer 3 reiti á sekúndu!',    // CHECK  "the snail goes 3 squares a second!"
        why: ['12 reitir á 4 sekúndum eru…', '…3 reitir á hverri sekúndu.'], // CHECK  "12 squares in 4 seconds are…" · "…3 squares in every second"
      },
    },
    'c8-grip': {
      title: 'Grip',                                 // CHECK  "grip"
      hook: 'Sama vélmenni – tvö ólík gólf.',        // CHECK  "the same robot – two different floors."
      ask: 'Hvar rennur hann lengra?',               // CHECK  "where does it slide further?"
      choices: { onFloor: 'Á gólfinu', onIce: 'Á svelli' }, // CHECK  "on the floor" · "on the ice"
      steps: {
        floor: 'Ýttu á örina – Hannes sleppir við línuna!', // CHECK  "tap the arrow – Hannes lets go at the line!" (the car drives itself and lets go: the same every time)
        ice: 'Nú á svelli! Ýttu aftur á örina.',     // CHECK  "now on ice! tap the arrow again."
        iceFar: 'Sjáðu! Miklu lengra!',               // CHECK  "look! much further!" (after the ice slide: two flags side by side)
        skate: 'Prófaðu að beygja á svellinu!',       // CHECK  "try turning on the ice!" (a quarter of a minute of driving about on it)
      },
      done: 'Á svelli rennur það miklu lengra!',     // CHECK  "on ice it slides much further!"
      why: ['Á svelli renna hjólin.', 'Núningur heldur hjólunum föstum.'], // CHECK  "on ice the wheels slide" · "friction holds the wheels"
      word: 'núningur',                              // CHECK  "friction"
    },
    'c8-gears': {
      title: 'Gírar',                                // CHECK  "gears"
      hook: 'Hratt eða sterkt? Prófum gírana!',      // CHECK  "fast or strong? let's try the gears!"
      ask: 'Hvaða gír ýtir 5 kössum upp?',           // CHECK  "which gear pushes 5 crates up?"
      choices: { gFast: 'Hratt', gNone: 'Enginn gír', gStrong: 'Sterkt' }, // CHECK  "Hratt" (the small cog) · "no gear" · "Sterkt" (the big cog)
      steps: {
        tryHill: 'Haltu inni – keyrðu upp brekkuna!', // CHECK  "hold it down – drive up the hill!" (band 1: the gear car with no gear, the first look)
        stall: 'Of þungt! Veljum gír.',               // CHECK  "too heavy! let's pick a gear." (it stalled; the guess card comes next)
        pickRace: 'Veldu gír á hjólin – svo Prófa!',  // CHECK  "pick a gear for the wheels – then Prófa!" (a tap on a wheel: the gear button; the race)
        race: 'Haltu inni – keyrðu í mark!',          // CHECK  "hold it down – drive to the finish!"
        hold: 'Haltu inni alla leið! Aftur.',         // CHECK  "hold it down all the way! again."
        raceWon: 'Hratt kom fyrst í mark!',           // CHECK  "Hratt came first to the finish!"
        raceTie: 'Jafnt! Veldu annan gír.',           // CHECK  "a tie! pick another gear." (no gear: the same car as Hannes's)
        raceSlow: 'Hannes vann! Veldu annan gír.',    // CHECK  "Hannes won! pick another gear." (Sterkt turns slowly)
        pickHill: 'Veldu gír – svo Prófa!',           // CHECK  "pick a gear – then Prófa!"
        push: 'Haltu inni – ýttu kössunum upp!',      // CHECK  "hold it down – push the crates up!"
        tooHeavy: 'Of þungt! Prófaðu annan gír.',     // CHECK  "too heavy! try another gear."
        hintStrong: 'Prófaðu sterka gírinn!',         // CHECK  "try the strong gear!" (the hint after two tries that got nowhere)
      },
      done: 'Sterkt kom öllum kössunum yfir!',        // CHECK  "Sterkt got all the crates over!"
      why: ['Hratt: snýst hratt, ýtir lítið.', 'Sterkt: snýst hægt, ýtir fast.'], // CHECK  "Hratt: turns fast, pushes little" · "Sterkt: turns slowly, pushes hard"
      word: 'gír',                                    // CHECK  "gear"
    },
    'c8-hill': {
      title: 'Brekkan',                              // CHECK  "the hill" – the chapter's Lokaverk
      hook: 'Komdu kössunum yfir brekkuna!',         // CHECK  "get the crates over the hill!"
      steps: {
        try: 'Prófaðu litla bílinn minn!',           // CHECK  "try my little car!" (two wheels and a Kúluhjól: it gets stuck)
        stuck: 'Hann komst ekki yfir! Lögum hann.',  // CHECK  "it didn't get over! let's fix it."
        fix: 'Breyttu bílnum – svo Prófa!',           // CHECK  "change the car – then Prófa!"
        wheels: 'Fleiri hjól sem keyra!',            // CHECK  the first hint: "more wheels that drive!"
        weight: 'Þyngd yfir hjólunum!',              // CHECK  the second hint: "weight over the wheels!"
        overWheels: 'Settu lóðið yfir hjólin!',      // CHECK  "put the weight over the wheels!" (after a miss with the Lóð somewhere else: Hannes points at the glowing ring)
        again: 'Aftur upp brekkuna!',                  // CHECK  "up the hill again!"
        stuck2: 'Enn ekki! Bættu hann meira.',       // CHECK  "still not! improve it more."
      },
      done: 'Kassarnir komust yfir brekkuna!',       // CHECK  "the crates got over the hill!"
      why: ['Prófa, bæta, prófa aftur.', 'Þannig vinna verkfræðingar.'], // CHECK  "test, improve, test again" · "that is how engineers work"
      word: 'verkfræðingur',                         // CHECK  "engineer"
      b2: { hook: 'Tveir kassar yfir brekkuna!', done: 'Báðir kassarnir komust yfir!' }, // CHECK  band 2: "two crates over the hill!" · "both crates got over!"
      b3: { hook: 'Þrír kassar yfir brekkuna!', done: 'Allir kassarnir komust yfir!' }, // CHECK  band 3: "three crates over the hill!" · "all the crates got over!"
    },
  },

  // grown-up menu
  menuTitle: 'Fyrir fullorðna',                     // CHECK
  menuClose: 'Loka',
  // the grown-up menu's tabs (src/ui/menu.js): what he has learnt · settings · backup and the report home · this device · about the game
  tabReport: 'Námsferill',                          // CHECK  "learning path"
  tabSettings: 'Stillingar',                        // CHECK  "settings"
  tabBackup: 'Afrit',                               // CHECK  "backup"
  tabDevice: 'Tæki',                                // CHECK  "device"
  tabAbout: 'Um',                                   // CHECK  "about"
  gateAsk: 'Reiknaðu dæmið til að opna stillingarnar.', // CHECK  the grown-up gate: a sum only a grown-up does at a glance
  gateErase: 'Stroka út',                           // CHECK  the gate's number pad: take the last digit away
  gateOk: 'Staðfesta',                              // CHECK  the gate's number pad: check the answer
  backup: 'Afrit',                                  // CHECK
  backupExport: 'Vista afrit',                      // CHECK
  backupImport: 'Sækja afrit',                      // CHECK
  backupDone: 'Afrit vistað',                       // CHECK
  backupLoaded: 'Afrit sótt',                       // CHECK
  backupAbout: 'Afrit er skrá sem þú geymir. Í henni eru vélmennin hans, stillingarnar og Námsferillinn. Heimilisfang skýrslunnar fer aldrei í hana.', // CHECK  "a backup is a file you keep yourself: his robots, the settings and the learning path. The report's address never goes in it."
  soundTitle: 'Hljóð, tónlist og titringur',       // CHECK
  sound: 'Hljóð',                                   // CHECK
  volume: 'Hljóðstyrkur',                           // CHECK
  music: 'Tónlist',                                 // CHECK
  musicVolume: 'Styrkur tónlistar',                 // CHECK
  vibration: 'Titringur',                           // CHECK
  on: 'Á',                                          // CHECK
  off: 'Af',                                        // CHECK
  vibrationNone: 'Ekki stutt á þessu tæki – við notum hljóð og hreyfingu', // CHECK
  fontTitle: 'Letur',                               // CHECK
  font: 'Lesletur',                                 // CHECK  the font for everything he reads
  fontSample: 'Hæ! Ég er Hannes. Þriggja hjóla bíll – 10 + 7 = 17', // CHECK  sample text in the chosen font
  helpTitle: 'Hjálparinn',                          // CHECK  "the helper" (the heading over Hannes's setting)
  help: 'Hjálp Hannesar',                           // CHECK  "Hannes's help": how much he says by himself
  helpMuch: 'Mikil',                                // CHECK  "much": his tips never fade
  helpNormal: 'Venjuleg',                           // CHECK  "normal": a tip stops once he has done the thing twice
  helpLittle: 'Lítil',                              // CHECK  "little": he starts every game resting
  // the daily report to the owner (src/core/report-home.js): one switch in the grown-up menu, what and why in two lines
  homeTitle: 'Framvinda',                           // CHECK  "progress" (the heading)
  homeSend: 'Senda framvindu til Magnúsar',         // CHECK  "send progress to Magnús" (the switch)
  homeWhat: 'Leikurinn sendir einu sinni á dag hvað hann gerir og hve lengi, ásamt vélmennunum hans og villukóðum. Aldrei neitt sem hann skrifar.', // CHECK  "once a day the game sends what he does and for how long, with his robots and error codes. Never anything he types."
  homeWhy: 'Svo Magnús sjái hvað honum finnst skemmtilegt, búi til meira af því og lagi það sem er erfitt.', // CHECK  "so Magnús sees what he enjoys, makes more of it and fixes what is hard"
  homeSent: 'Síðasta sending var {day}.',           // CHECK  "the last sending was <5. desember>"
  // the report's address (D-171): one pasted line, kept on this iPad only
  homeAddress: 'Heimilisfang skýrslu',              // CHECK  "the report's address" (the field's label)
  homeSave: 'Vista',                                // CHECK  "save"
  homeTest: 'Prófa',                                // CHECK  "try it" (sends a test post)
  homeRemove: 'Fjarlægja',                          // CHECK  "remove"
  homeBad: 'Þetta er ekki rétt lína. Límdu alla línuna sem þú fékkst.', // CHECK  "this isn't the right line. Paste the whole line you were given"
  homeSaved: 'Heimilisfangið er vistað á þessu tæki. Nú má kveikja á rofanum.', // CHECK  "the address is saved on this device. Now the switch can be turned on."
  homeTesting: 'Prófa …',                           // CHECK  "trying …"
  homeResult: {
    ok: 'Tókst! Skýrslan kemst heim.',              // CHECK  "it worked! the report gets home"
    no: 'Svarað var „nei“: leyndarmálið passar ekki. Límdu línuna aftur.', // CHECK  "answered 'no': the secret doesn't match. Paste the line again."
    other: 'Eitthvað annað svaraði. Er þetta heimilisfang skriftunnar?', // CHECK  "something else answered. Is this the script's address?"
    offline: 'Ekkert samband. Prófaðu aftur með netinu.', // CHECK  "no connection. Try again online."
    none: 'Ekkert heimilisfang vistað.',            // CHECK  "no address saved"
  },
  errors: 'Villukóðar',
  errorsCopy: 'Afrita',
  errorsClear: 'Hreinsa',
  errorsNone: 'Engar villur.',                      // CHECK
  // the learning report in the grown-up menu (src/ui/report.js, from the play diary src/core/diary.js)
  diarySave: 'Vista sem skrá',                      // CHECK  "save as a file"
  diaryClear: 'Hreinsa',                            // CHECK  "clear"
  diary: {
    none: 'Ekkert skráð enn.',                      // CHECK  "nothing noted yet"
    saved: 'Námsferill vistaður',                   // CHECK  "learning path saved"
    sure: 'Eyða öllu? Ýttu aftur.',                 // CHECK  "delete everything? press again" (the clear button, after the first tap)
    cleared: 'Námsferill hreinsaður',               // CHECK  "learning path cleared"
    weekdays: ['Sunnudagur', 'Mánudagur', 'Þriðjudagur', 'Miðvikudagur', 'Fimmtudagur', 'Föstudagur', 'Laugardagur'], // CHECK  the day's heading: "Þriðjudagur 1. desember"
    months: ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'], // CHECK
    played: 'Verkstæði {shop} mín. · Prófunarsalur {hall} mín.', // CHECK  "workshop … min · test hall … min" (minutes played that day)
    made: 'Gerði:',                                 // CHECK  "did:" (before the list of what he made and did)
    stuck: 'Gekk illa:',                            // CHECK  "went badly:" (before the day's stuck moments)
    // a sentence per kind of note (KINDS in src/core/diary.js); {what} = what it was about, {n} = how many (else ×n follows)
    kinds: {
      missed: 'Hlutur lenti þrisvar í röð utan við hring: {what}', // CHECK  "a part landed off a ring three times in a row: …"
      undoStorm: 'Tók margt til baka í einu (4 sinnum á 20 sekúndum)', // CHECK  "took a lot back at once (4 times in 20 seconds)"
      quickExit: 'Fór strax út aftur (innan 10 sekúndna): {what}', // CHECK  "left again at once (within 10 seconds): …"
      armLimit: 'Hélt armtakka inni þótt armurinn kæmist ekki lengra: {what}', // CHECK  "held an arm button though the arm could go no further: …"
      heavy: 'Armurinn réð ekki við þungann',       // CHECK  "the arm couldn't manage the weight"
      noPower: 'Vantaði rafmagn: {what}',           // CHECK  "had no power: …"
      sag: 'Of margir hlutir á einni rafhlöðu (allt varð hægt)', // CHECK  "too many parts on one battery (everything got slow)"
      fuse: 'Öryggið sló út (allt of mikið í einu)', // CHECK  "the fuse tripped (far too much at once)"
      empty: 'Rafhlaðan tæmdist',                   // CHECK  "the battery ran empty"
      hot: 'Hlutur hitnaði: of sterkt rafmagn fyrir hann', // CHECK  "a part got hot: too strong power for it"
      tipped: 'Vélmennið valt',                     // CHECK  "the robot tipped over"
      lean: 'Vélmennið hallaði mikið',              // CHECK  "the robot leaned far over"
      grabMiss: 'Greip í tómt þrisvar í röð: {what}', // CHECK  "grabbed at nothing three times in a row: …" (a toy was in reach)
      helpWake: 'Vakti Hannes til að fá hjálp: {what}', // CHECK  "woke Hannes for help: …"
      helpAgain: 'Bað Hannes að útskýra aftur: {what}', // CHECK  "asked Hannes to explain again: …"
      told: 'Hannes þurfti að segja: „{what}“',     // CHECK  "Hannes had to say: …" (a limit: his own line follows)
      partOn: 'Setti á: {what}',                    // CHECK  "put on: …"
      partOff: 'Tók af: {what}',                    // CHECK  "took off: …"
      wire: 'Tengdi snúru',                         // CHECK  "connected a cable"
      wireOff: 'Tók snúru úr',                      // CHECK  "took a cable out"
      paint: 'Málaði',                              // CHECK  "painted"
      undo: 'Tók til baka',                         // CHECK  "took back (undo)"
      robotNew: 'Bjó til nýtt vélmenni',            // CHECK  "made a new robot"
      robotCopy: 'Afritaði vélmenni',               // CHECK  "copied a robot"
      robotCode: 'Sótti vélmenni með kóða',         // CHECK  "fetched a robot with a code"
      robotNamed: 'Gaf vélmenni nafn',              // CHECK  "gave a robot a name"
      robotBinned: 'Henti vélmenni í ruslið',       // CHECK  "threw a robot in the bin"
      gift: 'Opnaði gjöf: {what}',                  // CHECK  "opened a gift: …"
      squares: ['Ók {n} reit', 'Ók {n} reiti'],     // CHECK  "drove n squares" (1, 21 … / 2, 5 …)
      dance: 'Lét vélmennið dansa',                 // CHECK  "made the robot dance"
      goal: 'Skoraði mark',                         // CHECK  "scored a goal"
      grab: 'Greip: {what}',                        // CHECK  "grabbed: …" (a claw caught a toy and held it)
      drop: 'Sleppti: {what}',                      // CHECK  "let go of: …"
      bigAir: 'Stökk hátt af rampi',                // CHECK  "jumped high off a ramp"
      helpRest: 'Gerði Hannes rólegan: {what}',     // CHECK  "made Hannes calm: …"
      lessonStart: 'Byrjaði á verkefni: {what}',    // CHECK  "started a lesson: …"
      lessonDone: 'Kláraði verkefni: {what}',       // CHECK  "finished a lesson: …"
      lessonLeft: 'Hætti í verkefni áður en því lauk: {what}', // CHECK  "stopped a lesson before it ended: <lesson>-<step>"
      programRun: 'Keyrði forrit (kubbar: {what})',  // CHECK  "ran a program (blocks: n)"
      more: 'Fleira',                               // CHECK  "more" (notes past the day's limit)
    },
    // what a note was about, where the game has no word for it elsewhere (screens, joints, directions)
    what: {
      shop: 'á verkstæðinu', hall: 'í prófunarsalnum', build: 'Smíða', paint: 'Mála', wires: 'Víra', garage: 'Bílskúr', // CHECK
      lab: 'í Tæknistofunni', garden: 'í garðinum', lesson: 'í verkefni', // CHECK  "in the lab, in the garden, in a lesson"
      wheels: 'hjólin', servo: 'servóið', fingers: 'klóin', up: 'upp', down: 'niður', // CHECK
      pin: 'keila', crate: 'kassi', domino: 'dómínókubbur', ball: 'bolti', // CHECK  the hall's toys: bowling pin, crate, domino, ball
    },
  },
  // the learning report's page (src/core/report.js makes its sentences, src/ui/report.js shows them). For a parent:
  // plain words, never scores, grades, levels or comparisons. **…** is shown bold. {h} = where "hann" goes when the
  // words are turned round ("setti{h} stærri rafhlöðu" → "setti stærri rafhlöðu" / "setti hann stærri rafhlöðu").
  report: {
    title: 'Námsferill',                            // CHECK  "learning path"
    sub: 'Það sem hann fann út – og það sem hann glímdi við.', // CHECK  "what he figured out – and what he struggled with"
    tabs: ['Dagur', 'Vika', 'Mánuður'],             // CHECK  "day, week, month"
    earlier: 'Fyrr',                                // CHECK  "earlier" (the ‹ button, for screen readers)
    later: 'Síðar',                                 // CHECK  "later" (the › button)
    today: 'Í dag',                                 // CHECK  "today" (the story's heading)
    thatDay: 'Þennan dag',                          // CHECK  "that day" (the story's heading on an earlier day)
    none: 'Enginn leikur skráður þennan dag.',      // CHECK  "no play noted that day"
    started: 'byrjaði',                             // CHECK  "started" (a session, in "Sýna allt")
    old: '(eldri skráning – aðeins talning)',       // CHECK  "(older record – counts only)": a day from before the report
    // the story: the day's strongest episodes, strongest first
    first: 'Í dag fann hann út að **{lesson}**.',   // CHECK  "today he figured out that …"
    also: 'Hann fann líka út að **{lesson}**.',     // CHECK  "he also figured out that …"
    did: '{problem}; hann {how} – {then}.',         // CHECK  "<the problem>; he <did this> – <and then it worked>"
    noHint: 'Þetta gerði hann án ábendingar frá Hannesi.', // CHECK  "he did this without a hint from Hannes"
    withHint: '{problem}. Með ábendingu frá Hannesi **{howTurned}** – {then}.', // CHECK  "<the problem>. With a hint from Hannes he <did this> – <then>"
    own: 'Hann fór aðra leið en Hannes stakk upp á.', // CHECK  "he went another way than Hannes suggested"
    back: 'Hann kom líka aftur að vandanum frá {day}: {problem}. Nú **{howTurned}** – {then}.', // CHECK  "he also came back to the problem from <day>: … Now he <did this> – <then>"
    known: 'Hann **tengdi nýjan hlut við rafmagn áður en hann prófaði** – án þess að neinn minnti hann á það.', // CHECK  "he wired a new part before testing – without anyone reminding him"
    met: 'Hann rakst á nýtt: {problem}.',           // CHECK  "he came across something new: …" (met, not solved: no claim)
    tried: 'Hann prófaði nýtt: {what}.',            // CHECK  "he tried something new: …"
    loops: 'Hann smíðaði og prófaði til skiptis, {times}.', // CHECK  "he built and tested by turns, n times"
    once: 'einu sinni',                             // CHECK  "once" ({times} for 1)
    times: ['{n} sinni', '{n} sinnum'],             // CHECK  "n times" ({times} for more; 21 sinni, 2 sinnum)
    played: ['Hann lék sér í {n} mínútu.', 'Hann lék sér í {n} mínútur.'], // CHECK  "he played for n minutes" (1, 21 … / 2, 5 …)
    moment: 'Hann lék sér í smástund.',             // CHECK  "he played for a little while" (under a minute)
    madeRobot: 'nýtt vélmenni',                     // CHECK  "a new robot" (in the "tried something new" list)
    lessonsDone: 'Í námskortinu kláraði hann {lessons}.', // CHECK  "on the course map he finished <the lessons>" (a lesson's check saw it done)
    lessonIdeas: 'Hugmyndirnar sem hann vann með: {ideas}.', // CHECK  "the ideas he worked with: <the ideas' names>" (what the finished lessons were about – the page told only their titles)
    lessonTitle: '„{title}“',                       // CHECK  a lesson's name in that list
    // the day
    time: 'Tíminn í dag',                           // CHECK  "the time today"
    minutes: 'mínútur',                             // CHECK
    workshop: 'Verkstæðið',                         // CHECK  "the workshop" (all its time, in "Sýna allt")
    rooms: { build: 'Smíða', hall: 'Prófunarsalur', wires: 'Víra', paint: 'Mála', garage: 'Bílskúr', shop: 'Annað', lab: 'Tæknistofan', garden: 'Garðsláttur', lesson: 'Í verkefnum' }, // CHECK  "Annað" = the rest of the workshop; "Í verkefnum" = in lessons (alongside the rooms, not in the ring)
    tiles: ['Lagaði sjálfur', 'Prófaði nýtt', 'Smíða → prófa', 'Mínútur'], // CHECK  "fixed it himself · tried something new · build → test · minutes"
    best: 'Það besta í dag',                        // CHECK  "the best today"
    bestText: '{problem}. Hann {how} – {then}.',    // CHECK  the highlight in one go
    tagTry: 'í {n}. tilraun',                       // CHECK  "at the n-th try"
    tagNoHint: 'án ábendingar',                     // CHECK  "without a hint"
    tagHint: 'með ábendingu',                       // CHECK  "with a hint"
    tagSeen: 'sást í prófunarsalnum',               // CHECK  "seen in the test hall" (the next drive confirmed it)
    tagBack: 'kom aftur að því',                    // CHECK  "came back to it"
    tagOwn: 'eigin leið',                           // CHECK  "his own way"
    hard: 'Var að glíma við',                       // CHECK  "was working on" (was "Gekk illa")
    tries: ['Reyndi {n} sinni', 'Reyndi {n} sinnum'], // CHECK  "tried n times" (21 sinni / 3 sinnum)
    solved: 'og fann út úr því.',                   // CHECK  "and figured it out"
    open: 'Ekki leyst enn.',                        // CHECK  "not solved yet"
    aside: 'Lagði það til hliðar.',                 // CHECK  "put it aside" (another robot from then on – never a failure)
    snap: 'Að hitta á hringina með hlut: {part}.',  // CHECK  "hitting the rings with a part: <part>" (the part's name as it is, so no case to change)
    snapEnd: ['{n} sinni utan við – svo tókst það.', '{n} sinnum utan við – svo tókst það.'], // CHECK  "n times off – then it worked" (21 sinni / 2 sinnum)
    grip: 'Að grípa hlut með klónni ({toy}).',      // CHECK  "grabbing a thing with the claw (…)" (signal 14: caught after misses)
    gripEnd: 'náði á endanum.',                     // CHECK  "got it in the end"
    // stuck moments without an episode, as struggles (counts only)
    stuck: {
      quickExit: 'Fór stundum strax út aftur.',     // CHECK  "sometimes left again at once"
      armLimit: 'Hélt armtakka inni þótt armurinn kæmist ekki lengra.', // CHECK  "held an arm button though the arm could go no further"
      undoStorm: 'Tók margt til baka í einu.',      // CHECK  "took a lot back at once"
      helpWake: 'Vakti Hannes til að fá hjálp.',    // CHECK  "woke Hannes for help"
      helpAgain: 'Bað Hannes að útskýra aftur.',    // CHECK  "asked Hannes to explain again"
      missed: 'Að hitta á hringina með hlut.',      // CHECK  "hitting the rings with a part"
      grabMiss: 'Að grípa hlut með klónni.',        // CHECK  "grabbing a thing with the claw" (missed 3 times, not caught that day)
      lessonLeft: 'Hætti í verkefni áður en því lauk.', // CHECK  "stopped a lesson before it ended"
    },
    ask: 'Spurðu hann',                             // CHECK  "ask him"
    askAny: { q: 'Hvað smíðaðir þú í dag?', note: 'Að segja frá því sem hann gerði festir það í minni.' }, // CHECK  "what did you build today? – telling about it makes it stick"
    seen: 'Hvar það sást í dag',                    // CHECK  "where it showed today"
    hints: ['Fór eftir {done} af {shown} ábendingu Hannesar. Leikurinn sér ekki hvort hann las þær sjálfur eða einhver las fyrir hann.',
      'Fór eftir {done} af {shown} ábendingum Hannesar. Leikurinn sér ekki hvort hann las þær sjálfur eða einhver las fyrir hann.'], // CHECK  "followed d of s of Hannes's hints; the game can't see whether he read them himself or someone read them to him" (s = 1, 21 … / 2, 5 …)
    all: 'Sýna allt',                               // CHECK  "show all" (the day's raw notes)
    allOld: 'Smáatriði eru geymd í 7 daga.',        // CHECK  "details are kept for 7 days"
    // the week
    perDay: 'Mínútur á dag · {total} alls',         // CHECK  "minutes a day · … in all"
    hoursMin: '{h} klst. {m} mín.',                 // CHECK  "h hours m min"
    min: '{m} mín.',                                // CHECK
    week: 'Vikan',                                  // CHECK  "the week"
    learned: 'Lærði',                               // CHECK  "learned"
    struggled: 'Glímdi við',                        // CHECK  "struggled with"
    triedWeek: 'Prófaði',                           // CHECK  "tried"
    learnedLine: '{lesson} ({day}{hint}).',          // CHECK  "<the lesson> (<day>, with Hannes's hint)"
    hintShort: ', með ábendingu Hannesar',          // CHECK  ", with Hannes's hint"
    openLine: '{problem} – ekki leyst enn.',        // CHECK  "<the problem> – not solved yet"
    snapLine: ['Að hitta á hringina: {n} tilraun.', 'Að hitta á hringina: {n} tilraunir.'], // CHECK  "hitting the rings: n tries" (1, 21 … / 2, 5 …)
    gripLine: ['Að grípa með klónni: {n} tilraun.', 'Að grípa með klónni: {n} tilraunir.'], // CHECK  "grabbing with the claw: n tries" (1, 21 … / 2, 5 …)
    robotLine: 'Smíðaði nýtt vélmenni.',            // CHECK  "built a new robot"
    robotsLine: ['Smíðaði {n} nýtt vélmenni.', 'Smíðaði {n} ný vélmenni.'], // CHECK  "built n new robots" (more than 1: 21, 31 … / 2, 5 …)
    loopsLine: 'Smíða → prófa {times}.',            // CHECK  "build → test n times"
    newLine: 'Notaði í fyrsta sinn: {parts}.',      // CHECK  "used for the first time: …"
    exLine: 'Gerði tilraunir: {what}.',             // CHECK  "experimented: …"
    nothing: '–',                                   // CHECK  nothing that week
    where: 'Hvar það sást',                         // CHECK  "where it showed"
    moved: 'Hugmyndir sem færðust áfram',           // CHECK  "ideas that moved on"
    // the month
    perWeek: 'Mínútur á viku',                      // CHECK  "minutes a week"
    month: 'Mánuðurinn',                            // CHECK  "the month"
    mostly: 'Hann hefur mest lært um **{ideas}**.', // CHECK  "he has learned most about …"
    oftener: 'Hann lagar núna oftar sjálfur það sem fer úrskeiðis.', // CHECK  "he now more often fixes what goes wrong himself" (only when the later weeks show it)
    tryOn: 'Hann prófar sig áfram – smíðar, keyrir, breytir, keyrir aftur.', // CHECK  "he works by trying – builds, drives, changes, drives again"
    monthLessons: 'Hann kláraði {stations} í námskortinu og vann með hugmyndirnar: {ideas}.', // CHECK  "he finished <n stations> on the course map and worked with the ideas: …" (a month of lessons and no fix of his own)
    stations: ['{n} stöð', '{n} stöðvar'],          // CHECK  "n stations" of the course map (1 stöð, 2 stöðvar, 21 stöð)
    quietMonth: 'Leikurinn sá ekkert sem hann fann út þennan mánuð. Rólegur tími segir ekkert um getu.', // CHECK  "the game saw nothing he figured out this month; a quiet time says nothing about ability"
    areasTitle: 'Svið – augnablik á viku',          // CHECK  "areas – moments a week"
    areaLines: {
      understand: '{ideas}.',                       // CHECK  the ideas he showed
      solve: '{n} vandamál leyst',                  // CHECK  "n problems solved" (vandamál and leyst are the same for 1 and for more)
      free: '{n} án ábendingar',                    // CHECK  "n without a hint"
      own: 'Fór {times} aðra leið en Hannes stakk upp á.', // CHECK  "went another way than Hannes suggested n times"
      robots: ['{n} nýtt vélmenni', '{n} ný vélmenni'], // CHECK  "n new robots" (1, 21 … / 2, 5 …)
      parts: ['{n} hlutur notaður í fyrsta sinn', '{n} hlutir notaðir í fyrsta sinn'], // CHECK  "n parts used for the first time" (1, 21 … / 2, 5 …)
      loops: 'smíða → prófa {times}',               // CHECK  "build → test n times"
      persist: 'Kom {times} aftur að vanda annan dag og leysti hann.', // CHECK  "came back to a problem on another day n times and solved it"
      persistSnap: 'Hélt áfram að reyna þar til hluturinn small á, {times}.', // CHECK  "kept trying until the part snapped on, n times"
      persistGrip: 'Hélt áfram að reyna þar til klóin náði taki, {times}.', // CHECK  "kept trying until the claw got hold, n times"
    },
    laterAreas: 'Stærðfræði og rökhugsun bætast við þegar verkefnin koma.', // CHECK  "maths and logic come in when the lessons come"
    ideasTitle: 'Hugmyndirnar',                     // CHECK  "the ideas"
    stages: ['kynntist', 'leysti', 'notar sjálfur'], // CHECK  "met · solved · uses it himself"
    since: 'notar sjálfur síðan {day}',             // CHECK  "uses it himself since …"
    waits: 'bíður – kemur með sterkari hlutum',     // CHECK  "waits – comes with stronger parts" (an idea no part can show yet)
    unseen: 'Það sem leikurinn sér ekki',           // CHECK  "what the game can't see"
    unseenText: 'Leikurinn sér bara það sem gerist í leiknum. Hann sér ekki hvort einhver hjálpaði, og rólegur dagur segir ekkert um getu. Hér eru engar einkunnir og enginn samanburður við önnur börn.', // CHECK
    allMonth: 'Eldri dagar eru geymdir sem ein lína hver. Smáatriði síðustu 7 daga: undir „Dagur“.', // CHECK
    footer: 'Allt geymt á þessu tæki. Ekkert fer annað nema þú vistir skrána.', // CHECK  "all kept on this device; nothing goes anywhere unless you save the file"
    // the areas: name and what it means
    areas: {
      understand: ['Skilningur', 'Hvernig hlutir virka'],   // CHECK  "understanding – how things work"
      solve: ['Lausnaleit', 'Fann vandann og lagaði'],      // CHECK  "problem solving – found the problem and fixed it"
      create: ['Sköpun og tilraunir', 'Nýtt prófað'],       // CHECK  "creating and experimenting – new things tried"
      persist: ['Þrautseigja', 'Hélt áfram'],               // CHECK  "persistence – kept at it"
    },
    // the ideas: name (map, tags), what he figured out (the story), the problem as he met it (by the line that opened it)
    ideas: {
      balance: { name: 'Jafnvægi', about: 'jafnvægi', lesson: 'vélmenni veltur síður ef það er lágt og breitt', then: 'og þá stóð það', ask: ['„Af hverju hætti vélmennið þitt að velta?“', 'Ef hann útskýrir punktinn og formið með eigin orðum hefur hann skilið það.'] }, // CHECK
      powerShare: { name: 'Afl: margir á einni rafhlöðu', about: 'rafmagn', lesson: 'ein rafhlaða ræður bara við visst marga hluti í einu', then: 'og þá hélt rafmagnið', ask: ['„Af hverju sló öryggið út?“', 'Ef hann segir að of margir hlutir drukku úr sömu rafhlöðu hefur hann skilið það.'] }, // CHECK
      wire: { name: 'Vír ber rafmagn', about: 'rafmagn', lesson: 'hlutur virkar bara ef vír liggur til hans frá rafhlöðu', then: 'og þá virkaði hann', ask: ['„Hvernig fær hjólið rafmagn?“', 'Ef hann bendir á vírinn frá rafhlöðunni hefur hann skilið það.'] }, // CHECK
      armLoad: { name: 'Þungi langt úti á armi', about: 'þunga á armi', lesson: 'þungi langt úti á armi er erfiðari fyrir servóið', then: 'og þá lyfti það', ask: ['„Af hverju er auðveldara að lyfta með stuttum armi?“', 'Prófið saman: haldið á bók með beinum handlegg og svo nær ykkur.'] }, // CHECK
      energy: { name: 'Orka tæmist og fyllist', about: 'rafmagn', lesson: 'stærri rafhlaða endist lengur', then: 'og þá entist það lengur', ask: ['„Hvað gerist þegar rafhlaðan tæmist?“', 'Ef hann segir að hún fyllist aftur í hvíld hefur hann tekið eftir því.'] }, // CHECK
      // the course's own ideas (a finished lesson: src/learn/lessons/)
      parts: { name: 'Hlutir smella á og af', about: 'smíði', lesson: 'hlutir smella á hringi og koma af aftur', then: '', ask: ['„Hvernig setur þú hlut á vélmennið?“', 'Ef hann sýnir þér hringina og örina til baka kann hann það.'] }, // CHECK
      axis: { name: 'Servó snýst um ás', about: 'smíði', lesson: 'servó snýst um ás eins og hurð á lömum', then: '', ask: ['„Af hverju fór armurinn upp en ekki bara í hring?“', 'Ef hann bendir á hvar armurinn situr á servóinu hefur hann skilið það.'] }, // CHECK
      lifter: { name: 'Armur og kló lyfta', about: 'smíði', lesson: 'servó, armur og kló saman lyfta hlutum', then: '', ask: ['„Hvernig tókst þú keiluna upp?“', 'Ef hann segir að klóin þurfi að grípa þvert hefur hann skilið það.'] }, // CHECK
      measure: { name: 'Mæling', about: 'mælingar', lesson: 'mæling er að telja jafnar einingar, reiti eða sekúndur', then: '', ask: ['„Hvernig veistu hvað þú keyrðir langt?“', 'Ef hann segir að hann hafi talið reitina hefur hann skilið það.'] }, // CHECK
      predict: { name: 'Spá fyrst, prófa svo', about: 'tilraunir', lesson: 'vísindafólk spáir fyrst og ber spána saman við það sem gerðist', then: '', ask: ['„Hvað spáðir þú – og hvað gerðist?“', 'Spyrjið hann hvort spáin hafi verið nálægt; óvænt útkoma er líka góð.'] }, // CHECK
      fairTest: { name: 'Sanngjörn prófun', about: 'tilraunir', lesson: 'ef tvennt breytist í einu veit enginn hvort þeirra skipti máli, svo breytum bara einu', then: '', ask: ['„Af hverju vann vélmennið hans Hannesar, þyngdin eða hraðinn?“', 'Ef hann segir að bara hraðinn hafi breyst í seinni prófuninni hefur hann skilið það.'] }, // CHECK
      momentum: { name: 'Hreyfing berst áfram', about: 'eðlisfræði', lesson: 'hlutur á ferð gefur því sem hann rekst á hreyfinguna sína', then: '', ask: ['„Af hverju féllu keilur sem vélmennið snerti ekki?“', 'Ef hann segir að ein keila felli aðrar hefur hann skilið það.'] }, // CHECK
      tries: { name: 'Mörg köst segja meira', about: 'tilraunir', lesson: 'eitt kast getur verið heppni, mörg köst segja meira', then: '', ask: ['„Felldir þú jafn margar keilur í hvert sinn?“', 'Ef hann segir að köstin hafi verið misjöfn og að fleiri köst segi meira hefur hann skilið það.'] }, // CHECK
      gravity: { name: 'Þyngdarkraftur', about: 'eðlisfræði', lesson: 'allt fellur jafn hratt, en hver hnöttur togar misfast', then: '', ask: ['„Af hverju féll kúlan hægar á tunglinu?“', 'Ef hann segir að tunglið togi minna en jörðin hefur hann skilið það.'] }, // CHECK
      program: { name: 'Forrit eru nákvæm', about: 'forritun', lesson: 'vélmenni gerir nákvæmlega það sem kubbarnir segja, í röð', then: '', ask: ['„Af hverju keyrði vélmennið á kassann?“', 'Ef hann bendir á kubbinn sem gleymdist hefur hann skilið það.'] }, // CHECK
      numberLine: { name: 'Talnalína', about: 'stærðfræði', lesson: 'að leggja saman er að fara áfram á talnalínu', then: '', ask: ['„Hvar lendir vélmennið ef það fer 3 og svo 4?“', 'Ef hann telur áfram frá 3 hefur hann skilið það.'] }, // CHECK
      turns: { name: 'Fjórðungar úr hring', about: 'stærðfræði', lesson: 'fjórar fjórðungsbeygjur eru heill hringur', then: '', ask: ['„Hvað þarf margar beygjur í heilan hring?“', 'Snúið ykkur saman heilan hring í fjórum beygjum.'] }, // CHECK
      pattern: { name: 'Mynstur', about: 'stærðfræði', lesson: 'mynstur er eitthvað sem endurtekur sig', then: '', ask: ['„Hvaða spor kemur næst í dansinum?“', 'Klappið mynstur saman og látið hann halda áfram.'] }, // CHECK
      chain: { name: 'Keðjuverkun', about: 'eðlisfræði', lesson: 'í keðju verður hver kubbur að ná þeim næsta', then: '', ask: ['„Af hverju hættu kubbarnir að detta?“', 'Ef hann bendir á of langt bil milli kubba hefur hann skilið það.'] }, // CHECK
      design: { name: 'Eigið vélmenni', about: 'smíði', lesson: 'hann getur sett það sem hann kann saman í eigið vélmenni', then: '', ask: ['„Hvað getur vélmennið þitt gert?“', 'Leyfðu honum að sýna þér það í prófunarsalnum.'] }, // CHECK
      powerLevel: { name: 'Styrkur ⚡', about: 'rafmagn', lesson: 'of sterkt rafmagn getur ofhitað hlut', then: 'og þá hætti hluturinn að hitna', ask: ['„Af hverju hitnaði hluturinn?“', 'Ef hann talar um of sterka rafhlöðu hefur hann skilið það.'] }, // CHECK
      loop: { name: 'Endurtekning', about: 'forritun', lesson: 'Aftur-kubburinn gerir sama verkið mörgum sinnum', then: '', ask: ['„Af hverju er forritið með Aftur styttra?“', 'Ef hann segir að Aftur geri sömu kubbana aftur hefur hann skilið það.'] }, // CHECK
      times: { name: 'Margföldun', about: 'stærðfræði', lesson: 'sama hoppið aftur og aftur er margföldun', then: '', ask: ['„Hvar lendir þú eftir þrjú hopp af tveimur?“', 'Ef hann telur 2, 4, 6 hefur hann skilið það.'] }, // CHECK
      perimeter: { name: 'Ummál', about: 'stærðfræði', lesson: 'leiðin hringinn í kringum form er allar hliðarnar lagðar saman', then: '', ask: ['„Hvað eru margir reitir hringinn um rétthyrninginn?“', 'Ef hann leggur saman allar fjórar hliðarnar hefur hann skilið það.'] }, // CHECK
      flight: { name: 'Boginn á boltanum', about: 'eðlisfræði', lesson: 'bolti flýgur áfram og jörðin togar hann niður í boga', then: '', ask: ['„Af hverju flaug boltinn í boga?“', 'Ef hann segir að jörðin togi boltann niður hefur hann skilið það.'] }, // CHECK
      throwPower: { name: 'Sterkari rafhlaða', about: 'rafmagn', lesson: 'sterkari rafhlaða kastar boltanum lengra', then: '', ask: ['„Hvor kastaði lengra – og af hverju?“', 'Ef hann bendir á sterkari rafhlöðuna hefur hann skilið það.'] }, // CHECK
      divide: { name: 'Deiling', about: 'stærðfræði', lesson: 'að skipta jafnt er deiling', then: '', ask: ['„Hvað fær hver karfa marga bolta?“', 'Ef hann segir hvað kemur í hverja körfu hefur hann skilið það.'] }, // CHECK
      lever: { name: 'Vegasalt og jafnvægi', about: 'eðlisfræði', lesson: 'vegasalt er í jafnvægi þegar kassar × sæti er jafnt báðum megin', then: '', ask: ['„Hve marga kassa þurfti á sæti 2?“', 'Ef hann segir að færri kassar langt frá miðjunni vegi jafnt og fleiri nær hefur hann skilið það.'] }, // CHECK
      pivot: { name: 'Snúningsmiðja', about: 'eðlisfræði', lesson: 'vélmenni snýst um miðjuna milli hjólanna', then: '', ask: ['„Af hverju teiknaði fremri penninn eyru?“', 'Ef hann bendir á miðjuna milli hjólanna hefur hann skilið það.'] }, // CHECK
      height: { name: 'Hæð gefur hraða', about: 'eðlisfræði', lesson: 'því hærra sem hluturinn byrjar, því hraðar og lengra rúllar hann', then: '', ask: ['„Af hverju rúllaði hann lengra af efsta merkinu?“', 'Ef hann segir að hærra upp gefi meiri hraða niðri hefur hann skilið það.'] }, // CHECK
      circle: { name: 'Hringur hjólsins', about: 'stærðfræði', lesson: 'hjól leggur brúnina á gólfið á hverjum hring', then: '', ask: ['„Hvað fer hjólið langt á einum hring?“', 'Ef hann segir að stærra hjól fari lengra á hverjum hring hefur hann skilið það.'] }, // CHECK
      wheelSize: { name: 'Stórt hjól, lítið hjól', about: 'eðlisfræði', lesson: 'stórt hjól er seint af stað en hraðara á endanum', then: '', ask: ['„Hvaða hjól vann langt kapp – og af hverju?“', 'Ef hann segir að stóra hjólið fari lengra á hverjum hring hefur hann skilið það.'] }, // CHECK
      symmetry: { name: 'Samhverfa', about: 'stærðfræði', lesson: 'vélmenni sem er eins báðum megin ekur beint', then: '', ask: ['„Af hverju ók skakka vélmennið í boga?“', 'Ef hann bendir á hjólin sem voru ólík hefur hann skilið það.'] }, // CHECK
      speed: { name: 'Hraði', about: 'stærðfræði', lesson: 'hraði er hve marga reiti vélmennið fer á hverri sekúndu', then: '', ask: ['„Hve marga reiti fer snigillinn á sekúndu?“', 'Ef hann skiptir reitunum á sekúndurnar hefur hann skilið það.'] }, // CHECK
      gears: { name: 'Gírar', about: 'eðlisfræði', lesson: 'hratt hjól ýtir lítið, sterkt hjól snýst hægt og ýtir fast', then: '', ask: ['„Hvaða gír kom kössunum upp brekkuna – og af hverju?“', 'Ef hann segir að sterki gírinn snúist hægt en ýti fast hefur hann skilið það.'] }, // CHECK
      friction: { name: 'Núningur', about: 'eðlisfræði', lesson: 'á hálu gólfi renna hjólin langt', then: '', ask: ['„Af hverju rann vélmennið svona langt á svellinu?“', 'Ef hann segir að hjólin nái ekki taki á svelli hefur hann skilið það.'] }, // CHECK
      solar: { name: 'Sólarorka', about: 'rafmagn', lesson: 'sólarsella gefur rafmagn bara þegar ljós fellur á hana', then: '', ask: ['„Af hverju hægði sólarbíllinn á sér í skugganum?“', 'Ef hann segir að sólarsellan þurfi ljós hefur hann skilið það.'] }, // CHECK
    },
    problems: {
      tipped: 'Það valt í prófunarsalnum',          // CHECK  "it tipped over in the test hall"
      lean: 'Það hallaði mikið í prófunarsalnum',   // CHECK  "it leaned far over in the test hall"
      red: 'Þyngdin sýndi að það myndi velta',      // CHECK  "the weight view showed it would tip"
      powerFuse: 'Öryggið sló út',                  // CHECK  "the fuse tripped"
      powerSag: 'Allt varð hægt – of margir á einni rafhlöðu', // CHECK  "everything got slow – too many on one battery"
      noPower: 'Hlutur fékk ekki rafmagn',          // CHECK  "a part got no power" (noPower…, needWire…)
      tooHeavy: 'Armurinn réð ekki við þungann',    // CHECK  "the arm couldn't manage the weight"
      powerEmpty: 'Rafhlaðan tæmdist',              // CHECK  "the battery ran empty"
      powerHot: 'Hlutur hitnaði – of sterkt rafmagn', // CHECK  "a part got hot – too strong power"
    },
    // how he fixed it ({h}: see above)
    how: {
      lower: 'færði{h} þyngdina neðar',             // CHECK  "moved the weight lower"
      wider: 'gerði{h} vélmennið breiðara',          // CHECK  "made the robot wider"
      fewer: 'tók{h} hluti af',                     // CHECK  "took parts off"
      moved: 'færði{h} þyngdina til',               // CHECK  "moved the weight about"
      bigger: 'setti{h} stærri rafhlöðu',           // CHECK  "put on a bigger battery"
      second: 'bætti{h} við annarri rafhlöðu',      // CHECK  "added a second battery"
      wired: 'tengdi{h} vír',                       // CHECK  "connected a wire"
      shorter: 'skipti{h} langa arminum út fyrir stuttan', // CHECK  "swapped the long arm for a short one"
      lighter: 'létti{h} á arminum',                // CHECK  "made the arm lighter"
      nearer: 'færði{h} þungann nær',               // CHECK  "moved the weight nearer"
      stronger: 'setti{h} sterkara servó',          // CHECK  "put on a stronger servo" (the Kraftservó in the strained servo's place)
      weaker: 'setti{h} veikari rafhlöðu',          // CHECK  "put on a weaker battery"
    },
    // the experiments he tried (the hall)
    // Hannes's wish of the day, done: what he did, then "(ósk Hannesar)" – among the things he tried that day
    wishes: {
      hill: 'keyrði upp brekkuna', pins: 'felldi fimm keilur', goal: 'skoraði mark', geysir: 'lét Geysi skjóta vélmenninu upp',
      dominoes: 'felldi dómínókubbana', far: 'keyrði tuttugu reiti í einu',
      moon: 'keyrði tíu reiti á Tunglinu', dance: 'lét vélmennið dansa', spin: 'sneri vélmenninu heilan hring',
      paint: 'málaði vélmennið í einum lit', horn: 'flautaði með flautu', boost: 'þaut með loftþotu', bubbles: 'blés sápukúlur',
      strike: 'felldi allar tíu keilurnar með bolta', crate: 'ýtti kassa á byrjunarreitinn', moonJump: 'stökk hátt á Tunglinu', rampJump: 'stökk af stökkpallinum', // CHECK (rampJump)
      marsHill: 'keyrði upp brekkuna á Mars', lift: 'lyfti keilu með kló', wheels: 'smíðaði vélmenni á sex hjólum',
      solar: 'keyrði á sólarorku', carry: 'bar keilu þrjá reiti',
    }, // CHECK
    wishOf: '{what} (ósk Hannesar)',                // CHECK  "… (Hannes's wish)"
    ex: { moon: 'keyrði á Tunglinu', mars: 'keyrði á Mars', geysir: 'lét Geysi skjóta sér upp', boost: 'flaug með loftþotu', lift: 'sneri servói svo armurinn lyftist' }, // CHECK  … lift: "turned a servo so the arm lifts"
    // a day before an earlier one: "frá mánudeginum" ("from Monday")
    fromDay: ['sunnudeginum', 'mánudeginum', 'þriðjudeginum', 'miðvikudeginum', 'fimmtudeginum', 'föstudeginum', 'laugardeginum'], // CHECK
    dayShort: ['sun', 'mán', 'þri', 'mið', 'fim', 'fös', 'lau'], // CHECK
    dayLetter: ['s', 'm', 'þ', 'm', 'f', 'f', 'l'], // CHECK  the week's columns
    monthShort: ['jan', 'feb', 'mar', 'apr', 'maí', 'jún', 'júl', 'ágú', 'sep', 'okt', 'nóv', 'des'], // CHECK
    // what an episode came to, in "Sýna allt"
    outcomes: { met: 'kynntist', fixed: 'lagað', confirmed: 'lagað, staðfest', known: 'notar sjálfur', undone: 'tekið til baka', lesson: 'kláraði verkefnið' }, // CHECK
  },
  // the licences page in the grown-up menu (src/ui/licences.js): what the game uses that others made, and their licences
  licencesTitle: 'Leyfi',                           // CHECK  "licences" (the menu's heading and the page's title)
  licencesAbout: 'Leikurinn notar opinn hugbúnað og letur sem aðrir gerðu. Hér eru leyfin þeirra í heild.', // CHECK  "the game uses open software and fonts that others made. here are their licences in full."
  licencesOwner: '© 2026 Björn Magnus Andersson. Allur réttur áskilinn.', // CHECK  "© 2026 … All rights reserved." (the game's own copyright, as in LICENSE)
  licences: {
    uses: { graphics: 'þrívíddin', physics: 'eðlisfræðin', font: 'letur' }, // CHECK  what each does in the game: "the 3D", "the physics", "a font" (after its name: "three.js – þrívíddin")
    missing: 'Leyfin náðust ekki. Opnaðu aftur með netsambandi.', // CHECK  "the licences couldn't be fetched. open again with an internet connection."
  },
  quality: 'Myndgæði',                              // CHECK
  qualityTop: 'hæst',                               // CHECK  the best quality tier this device may climb to
  screen: 'Skjár',                                  // CHECK  "screen" (its size in the info line: which iPad this is)
  smallIPad: 'lítill iPad',                         // CHECK  "small iPad": a 2–3 GB iPad, started on WebGL 2 at 'low'
  oldSafari: 'gamall Safari',                       // CHECK  "old Safari": Safari 16 or older (an old iPad starts at the 'floor' tier)
  floats: 'fleytitölur',                            // CHECK  "floating-point pictures": can WebGL 2 draw into them (✓/✗; without, the 3D is black)
  draws: 'teikniköll',                              // CHECK  "draw calls" per picture
  lostTimes: 'Datt út',                             // CHECK  "fell out": how often the 3D was lost on this device (RA-G02)
  startTime: 'Ræsing',                              // CHECK  "start-up" (how long the last start took, in seconds)
  version: 'Útgáfa',
  preview: 'prufa',                                 // CHECK  marks the preview copy ("test") in the info line
  deviceTitle: 'Þetta tæki',                        // CHECK  "this device" (the heading over the info rows)
  graphics: 'Myndvinnsla',                          // CHECK  "graphics" (which drawing engine runs)
  speed: 'Hraði',                                   // CHECK  "speed" (frames a second, CPU time, draw calls)
  aboutTitle: 'Um leikinn',                         // CHECK  "about the game"
  aboutOpen: 'Opna kynningarsíðuna',                // CHECK  "open the about page"
  installHelp: 'Á iPad: Deila → Setja á heimaskjá. Þá geymast vélmennin örugglega.', // CHECK

  // part names, by part id (short words a child reads)
  parts: {
    'chassis-car3': 'Þriggja hjóla bíll',           // CHECK
    'chassis-car4': 'Fjórhjóla bíll',               // CHECK
    'chassis-draw': 'Teiknivagn',                   // CHECK  "drawing cart" (chapter 4's: a pen well between its wheels)
    'chassis-plate': 'Plata',                       // CHECK
    'chassis-box': 'Kassi',                         // CHECK
    brain: 'Heili',                                 // CHECK
    'brain-super': 'Ofurheili',                     // CHECK  "super brain" (gift 20 Dec)
    'power-aa': 'Rafhlöðubox',                      // CHECK
    'power-pack': 'Hleðslupakki',                   // CHECK  power pack
    'power-lightning': 'Eldingarpakki',             // CHECK  lightning pack
    'power-burst': 'Skotkubbur',                    // CHECK  burst block
    'power-solar': 'Sólarsella',                    // CHECK  solar cell
    'servo-disk': 'Servó',                          // CHECK
    'servo-strong': 'Kraftservó',                   // CHECK  "power servo": the strong servo (gift part, ⚡2)
    'mover-wheel': 'Hjól',                          // CHECK
    'mover-wheel-big': 'Stórhjól',                  // CHECK
    'mover-caster': 'Kúluhjól',                     // CHECK
    'mover-wheel-free': 'Frjálst hjól',             // CHECK  "free wheel": a wheel with no motor (a cart's wheel)
    'mover-feet': 'Kassafætur',                     // CHECK  "box feet": a pair of square feet (gift part)
    'arm-short': 'Stuttur armur',                   // CHECK
    claw: 'Kló',                                    // CHECK
    'arm-long': 'Langur armur',                     // CHECK
    'arm-tentacle': 'Kolkrabba­armur',              // CHECK  "octopus arm": the tentacle (gift part; ­: an invisible hyphen, so the long word can break on a tile)
    turntable: 'Snúnings­diskur',            // CHECK  (­: an invisible hyphen, so the long word can break on a tile)
    gripper: 'Gripur',                              // CHECK
    scoop: 'Skófla',                                // CHECK
    flipper: 'Flipi',                               // CHECK
    spinner: 'Snúður',                              // CHECK
    mower: 'Sláttuvél',                             // CHECK  "mower"
    thrower: 'Kastari',                             // CHECK  "thrower": the throwing arm (chapter 6's reward)
    'pen-arm': 'Penna­armur',                       // CHECK  "pen arm": draws on the floor (chapter 4's reward; ­: an invisible hyphen, so the long word can break on a tile)
    ballast: 'Lóð',                                 // CHECK  "a weight": heavy ballast
    'armour-wedge': 'Brynja',                       // CHECK  "armour": a wedge plate for the front
    'lifter-fork': 'Lyftigaffall',                  // CHECK  "lifting fork": a crane fork (chapter 5's reward)
    'mover-wheel-monster': 'Tröllahjól',            // CHECK  "troll wheel": the monster wheel (gift part)
    booster: 'Loftþota',                            // CHECK  "air jet": the booster (gift part)
    'light-bar': 'Ljósaborði',                      // CHECK  "light ribbon": the light bar (gift part)
    bubbles: 'Sápukúlu­blásari',                    // CHECK  "soap-bubble blower" (gift part; ­: an invisible hyphen, so the long word can break on a tile)
    light: 'Ljós',                                  // CHECK  "light": a lamp
    horn: 'Flauta',                                 // CHECK  "horn"
    antenna: 'Loftnet',                             // CHECK  "antenna"
    flag: 'Fáni',                                   // CHECK  "flag"
    'eye-screen': 'Augnaskjár',                     // CHECK  "eye screen"
    'shoulder-spikes': 'Axlagaddar',                // CHECK  "shoulder spikes": round toy spikes (gift part)
    'plate-riveted': 'Hnoðplata',                   // CHECK  "riveted plate": an armour plate (gift part)
    cape: 'Skikkja',                                // CHECK  "cape"
    'cape-short': 'Herðaslá',                       // CHECK  "shoulder cape"
    'mask-band': 'Augngríma',                       // CHECK  "eye mask": a band across the eyes
    'mask-hood': 'Glímugríma',                      // CHECK  "wrestling mask": a show-wrestler's face
    'mask-visor': 'Skyggni',                        // CHECK  "visor": racer's goggles
  },
};

/**
 * The words of a line Hannes says: a key of T.hannesSays, or a dotted path into T (a lesson's line:
 * 'lessons.s1-part.hints.0'), or – when it is neither – the key itself.
 * @param {string} key
 * @returns {string}
 */
export function lineOf(key) {
  if (Object.hasOwn(T.hannesSays, key)) return T.hannesSays[key];
  const found = key.split('.').reduce((at, k) => (at && typeof at === 'object' ? at[k] : undefined), /** @type {any} */ (T));
  return typeof found === 'string' ? found : key;
}
