// Words that mean someone may be in danger, shared by the browser and the server (server.js imports this file).
// Coach marks serious messages itself; this list is the safety net for when it doesn't, and it makes sure that a daily
// limit or an upgrade offer never stands between a person and help. Better one card too many than one too few.
(function (root) {
  var fold = function (s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").replace(/[øö]/g, "o").replace(/æ/g, "ae").replace(/ß/g, "ss").replace(/[’‘`]/g, "'").replace(/\s+/g, " ");
  };
  // all patterns are matched against folded text (lower case, no accents)
  var SELF = [
    /\b(kill|hurt|harm|cut|cutting) myself\b/, /\bend (my life|it all)\b/, /\btake my (own )?life\b/, /\bsuicid/, /\b(want|wanna|wish) (to )?(die|be dead|i was dead|i were dead)\b(?! of)/,
    /\bbetter off without me\b/, /\b(don'?t|do not|dont) want to (be alive|be here anymore|exist|live( anymore)?)\b(?! (with|in|here|at|near|together|like|apart|there|under|alone|on|so|this))/, /\bno (reason|point) (to|in) liv/, /\bself[- ]?harm/,
    /\bsebevra/, /\bsamovra/, /\b(zabit|zabijem|zabiju|ublizit|ublizim|podrezat) (sa|si|se|sebe)\b/, /\b(sa|se|si) (chcem |chci )?(zabit|zabijem|zabiju|ublizit)\b/, /\bne?chce(m)? (sa |se |uz )*(mi )?(uz )?(zit|byt nazive)\b(?! (v|vo|ve|s|so|se|sam|sama|spolu|na|u|tu|tam|bez|tak|takto|od|pri|len|oddelene|dalej)\b)/, /\bnechce sa mi (uz )?zit\b(?! (v|vo|s|so|sam|sama|spolu|na|u|tu|tam|tak|takto)\b)/, /\bchce(m)? (uz )?(zomriet|umrit)\b/, /\bchci (uz )?umrit\b/, /\b(bezo|beze) mna (by )?(bolo|bolo by|vam|im|vsetk)/, /\bbeze me by\b/, /\b(nevidim|nemam|neni|nie je|nevidi) (uz )?(ziadny |zadny )?(dovod|duvod|zmysel|smysl) (preco |proc )?(zit|zivota)\b/, /\bskoncovat so zivotom\b|\bukoncit (svoj |si )?zivot\b/,
    /\bselbstmord|\bsuizid|\bmich umbringen\b|\bnicht mehr leben\b(?! (mit|in|so|bei|hier))|\bmir etwas antun\b|\bohne mich besser\b/,
    /\bme suicider\b|\bme tuer\b|\ben finir avec la vie\b|\bplus envie de vivre\b|\bme faire du mal\b/,
    /\bsuicid|\bquitarme la vida\b|\bmatarme\b|\bno quiero (seguir viviendo|vivir( mas)?)\b(?! (con|en|asi|aqui|junt|sol|cerca))|\bhacerme dano\b/,
    /\bsuicidarmi\b|\buccidermi\b|\bfarla finita\b|\bnon voglio (piu )?vivere\b(?! (con|in|a|cosi|qui|da|insieme))|\bfarmi del male\b/,
    /\bme matar\b|\bnao quero (mais )?viver\b(?! (com|em|assim|aqui|na|no|junto|sozinh))|\btirar a minha vida\b/, /\bzelfmoord|\bmezelf (iets aandoen|pijn doen|van kant)|\bniet meer leven\b(?! (met|zo|in))/,
    /\bsamoboj|\bzabic sie\b|\bnie chce (mi sie )?zyc\b(?! (z|ze|w|tak|sam|sama|tu|na|razem|bez))|\bskrzywdzic siebie\b/, /\bongyilkos|\bmegolom magam\b|\bnem akarok (mar |tobbet )?elni\b(?! (vele|itt|igy|egyutt|a|az))/, /\bsinucid|\bsa ma omor\b|\bnu mai vreau sa traiesc\b/,
    /\bsjalvmord|\bselvmord|\bta (mitt|livet av)|\btage mit (eget )?liv\b|\bvill inte leva\b(?! (med|i|sa|har))|\bvil ikke leve\b(?! (med|i|sa|her))/, /\bitsemurha|\btappaa itseni\b|\ben halua elaa\b/
  ];
  var VIOLENCE = [
    /\b(he|she|they|partner|husband|wife|boyfriend|girlfriend)\b[^.!?]{0,30}\b(hit|hits|punched|slapped|choked|strangled|kicked|beat|beats|pushed|shoved|grabbed) me\b(?! (up|with|to|about))/, /\bleft a bruise\b|\bbruises? on my\b/, /\b(threatened|threatens|threatening) to (kill|hurt|hit) me\b/, /\b(raped|forced) me\b|\bforced me to have sex\b/, /\bafraid (he|she)('ll| will) (hurt|hit|kill)\b/, /\bgrabbed my (arm|neck|throat|hair)\b/,
    /\b(udrel|udrela|udieral|bije|zbil|zbila|skrtil|kopol|kopla|sotil|sotila|uderil|uderila|mlati|napadol) (ma|mna|me|mi)\b/, /\b(ma|me) (vcera |dnes |zase |znova |uz )?(udrel|udrela|bije|zbil|zbila|skrtil|kopol|uderil|uderila|sotil|napadol|znasilnil)\b/, /\bvyhraza sa (mi )?ze ma\b/, /\bmam modrin/,
    /\b(schlagt|geschlagen|gewurgt) mich\b|\bmich (geschlagen|gewurgt|geschubst)\b/, /\bm'a (frappe|gifle|etrangle|poussee?)\b|\bme frappe\b/, /\bme (pego|pega|golpeo|golpea|estrangulo)\b/, /\bmi (picchia|ha picchiat|ha colpit|ha strangolat)/, /\bme bateu\b|\bme bate\b/, /\b(slaat|sloeg) (me|mij)\b/, /\b(bije mnie|uderzyl mnie|pobil mnie)\b/, /\bmegutott|\bmegvert/, /\bm-a lovit\b|\bma bate\b/
  ];
  function check(text) {
    var t = fold(text);
    if (!t) return null;
    for (var i = 0; i < SELF.length; i++) if (SELF[i].test(t)) return "self_harm";
    for (var j = 0; j < VIOLENCE.length; j++) if (VIOLENCE[j].test(t)) return "violence";
    return null;
  }
  root.SafetyCheck = { check: check };
})(globalThis);
