// "דברים": the verses a prophet can speak in a persuasion battle.
// type drives the matchup chart in rules/battle.js; ref is the verse quoted on screen.
const m = (name, type, ref, power = 10, extra = {}) => ({ name, type, ref, power, ...extra });
const pray = (name, ref, heal = 0.4, uses = 2) => ({ name, type: "תפילה", ref, power: 0, heal, uses });

export const MOVES = {
  // משה
  mi_ladonai: m("מי לה' אליי", "תוכחה", "@Shemot|32|26", 11),
  uvacharta: m("ובחרת בחיים", "נחמה", "@Devarim|30|19", 10),
  hityatzvu: m("התייצבו וראו", "אות", "@Shemot|14|13", 10),
  vayechal: pray("ויחל משה", "@Shemot|32|11"),
  shiru: m("שירו לה'", "נחמה", "@Shemot|15|21", 12),
  al_tiru: m("וה' איתנו", "אות", "@Bamidbar|14|9", 12),
  yevarechecha: pray("ברכת כוהנים", "@Bamidbar|6|24", 0.5, 1),
  // שמואל
  im_bechol: m("אם בכל לבבכם", "תוכחה", "@Shmuel I|7|3", 11),
  shmoa: m("שמוע מזבח טוב", "משל", "@Shmuel I|15|22", 11),
  veetpalel: pray("ואתפלל בעדכם", "@Shmuel I|7|5"),
  hadavar_hagadol: m("הדבר הגדול", "אות", "@Shmuel I|12|16", 11),
  ein_kadosh: m("אין קדוש כה'", "נחמה", "@Shmuel I|2|2", 12),
  kum: m("קום כי זה היום", "אות", "@Shoftim|4|14", 13),
  daber: pray("דבר כי שומע עבדך", "@Shmuel I|3|10", 0.5, 1),
  // נתן
  kivsa: m("משל כבשת הרש", "משל", "@Shmuel II|12|1", 13),
  ata_haish: m("אתה האיש", "תוכחה", "@Shmuel II|12|7", 13),
  madua: m("מדוע בזית", "תוכחה", "@Shmuel II|12|9", 11),
  heevir: m("גם ה' העביר", "נחמה", "@Shmuel II|12|13", 11),
  lev_tahor: pray("לב טהור", "@Tehillim|51|12"),
  aleh_hakem: m("עלה הקם מזבח", "מעשה סמלי", "@Shmuel II|24|18", 12),
  lev_shomea: pray("לב שומע", "@Melachim I|3|9"),
  tzror: m("צרורה בצרור החיים", "משל", "@Shmuel I|25|29", 12),
  // אליהו
  tal: m("טל ומטר", "אות", "@Melachim I|17|1", 12),
  ad_matai: m("עד מתי אתם פוסחים", "תוכחה", "@Melachim I|18|21", 12),
  aneni: pray("ענני ה' ענני", "@Melachim I|18|37"),
  haratzachta: m("הרצחת וגם ירשת", "תוכחה", "@Melachim I|21|19", 13),
  et_asher: m("אותו אדבר", "תוכחה", "@Melachim I|22|14", 14),
  pi_shnayim: pray("פי שניים ברוחך", "@Melachim II|2|9", 0.5, 1),
  lo_lachem: m("לא לכם המלחמה", "נחמה", "@Divrei Hayamim II|20|15", 13),
  imachem: m("ה' עמכם בהיותכם עמו", "משל", "@Divrei Hayamim II|15|2", 13),
  // עמוס
  shlosha: m("על שלושה פשעי ישראל", "תוכחה", "@Amos|2|6", 12),
  vayigal: m("ויגל כמים משפט", "תוכחה", "@Amos|5|24", 13),
  dirshuni: m("דרשוני וחיו", "נחמה", "@Amos|5|4", 12),
  slach_na: pray("סלח נא", "@Amos|7|2"),
  arye: m("אריה שאג", "אות", "@Amos|3|8", 12),
  shuva: m("שובה ישראל", "נחמה", "@Hoshea|14|2", 14),
  kiru: m("קרעו לבבכם", "משל", "@Yoel|2|13", 13),
  // ישעיהו
  kerem: m("שירת הכרם", "משל", "@Yeshayahu|5|1", 14),
  rachatzu: m("רחצו הזכו", "תוכחה", "@Yeshayahu|1|16", 13),
  kasheleg: m("כשלג ילבינו", "נחמה", "@Yeshayahu|1|18", 13),
  taaminu: m("אם לא תאמינו", "אות", "@Yeshayahu|7|9", 13),
  hineni: pray("הנני שלחני", "@Yeshayahu|6|8"),
  higid: m("הגיד לך אדם מה טוב", "משל", "@Michah|6|8", 15),
  // ירמיהו
  heichal: m("היכל ה' היכל ה'", "תוכחה", "@Yirmiyahu|7|4", 14),
  ol: m("העול על הצוואר", "מעשה סמלי", "@Yirmiyahu|27|2", 15),
  shuvu_banim: m("שובו בנים שובבים", "נחמה", "@Yirmiyahu|3|22", 14),
  esh_boeret: pray("כאש בוערת", "@Yirmiyahu|20|9"),
  sadot: m("עוד יקנו שדות", "מעשה סמלי", "@Yirmiyahu|32|15", 14),
  bakshu: m("בקשו ענווה", "נחמה", "@Tzefaniah|2|3", 15),
  tzadik: m("וצדיק באמונתו יחיה", "אות", "@Chavakuk|2|4", 15),
  // יחזקאל
  lev_chadash: m("לב חדש ורוח חדשה", "נחמה", "@Yechezkel|18|31", 15),
  chai_ani: m("שובו שובו", "תוכחה", "@Yechezkel|33|11", 15),
  hanave: m("הינבא על העצמות", "אות", "@Yechezkel|37|4", 16),
  levena: m("הלבנה והמצור", "מעשה סמלי", "@Yechezkel|4|1", 15),
  ahah: pray("אהה ה'", "@Yechezkel|9|8"),
  // חגי
  simu: m("שימו לבבכם", "תוכחה", "@Chaggai|1|5", 16),
  haet: m("העת לכם", "משל", "@Chaggai|1|4", 16),
  chazak: m("חזק כל עם הארץ", "נחמה", "@Chaggai|2|4", 16),
  gadol: m("גדול יהיה כבוד הבית", "אות", "@Chaggai|2|9", 16),
  lo_bechayil: pray("לא בחיל ולא בכוח", "@Zechariah|4|6", 0.5, 2),
  veheshiv: m("והשיב לב אבות", "נחמה", "@Malachi|3|24", 17)
};
for (const [id, mv] of Object.entries(MOVES)) mv.id = id;
