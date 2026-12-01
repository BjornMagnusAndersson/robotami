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
    brain: 'Heili',                                 // CHECK
    'power-aa': 'Rafhlöðubox',                      // CHECK
    'servo-disk': 'Servó',                          // CHECK
    'arm-short': 'Stuttur armur',                   // CHECK
    claw: 'Kló',                                    // CHECK
  },
};
