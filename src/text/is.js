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
