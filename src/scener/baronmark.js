// @ts-check
// Baronen på marken i fäktningen (kapitel 5, beslut 129.5 och 132.4, manus 22 Till Teknik punkt 2). Samma
// gränssnitt som Duellfigur och BaronStege (ropar, ratt, fel, vinst, taBort och img), så att ordduellen i spel.js
// inte behöver veta vem motståndaren är.
//
// Med Stils bilder (lev139 och lev144, LASMIG_144 §2) står han öster om hjälten, med ansiktet åt väster mot honom, och
// hjälten står vänd åt höger. Baronens bilder är 48 × 32, hjältens 32 × 40, med fötterna på nederkantens mitt. Det är en
// riktig fäktning (144.6.2) där hjälten aldrig anfaller: han står i garde, hälsar och parerar, och allt som går fel är
// baronens egna utfall.
// - start: hjälten hälsar med staven (hjalte_halsar_<h>_01–03) och baronen bugar (baronen_faktning_bugar_<h>_01–02).
//   Sedan står båda i garde: hjälten andas (hjalte_garde_<h>_01–02, ca 600 ms) och baronen gungar i sin överdrivna
//   en garde (baronen_garde_<h>_01–02, ca 400 ms). Herr Skata lyfter vingen som domare;
// - skrytet: han snurrar paraplyet (baronen_faktning_snurrar_<h>_01–03) medan repliken står;
// - rätt kort: utfall (baronen_faktning_utfall_<h>_01–02, ett kliv fram), hjälten parerar (hjalte_parerar_<h>_01–02)
//   med pling, en paus på ca 300 ms så att paraden syns, och han backar ett steg (baronen_backar_<h>_01–02);
//   hjälten följer efter med lika långt steg (146.4), så att ronderna flyttar dem från regi_faktning mot stolpen;
// - fel kort: han fintar och poserar mitt i utfallet (baronen_finte_<h>_01–03). Var tredje gång snubblar han i stället
//   på sin finte (baronen_snubblar_<h>_01–03) och rättar till hatten (baronen_ratta_hatten_<h>_01–02). Ett steg fram,
//   och hjälten backar lika långt (146.4);
// - segern: den sista paraden, och paraplyet fäller ihop sig över honom (paraplyet_faller_ihop_<h>_01–03, plopp).
//   Mellanscenen efter (baronen_bugar) är kravlar ut, bugar med hatten på sned, och hjälten hälsar till sist;
// - ca 150 ms per bild i utfall, finte och snubbel, och ca 400 ms i garde.
// - Herr Skata sitter på skylten som domare (herr_skata_domare_<h>_01–02) så länge duellen pågår.
// Utan Stils bilder (en äldre atlas) står han ovanför hjälten i sin gångbild, med ett paraply i gråbox.
//
// 147.3 (lev146 och lev146b, LASMIG_146 §1 och 146b §1): slag mot parad, som Zorro och en jediriddare. Hjälten
// anfaller aldrig: staven rör bara paraplyet, och ljusspåren och gnistan är vita.
// - skrytet i rond 1: baronen snurrar paraplyet över huvudet (baronen_flourish_<h>_01–03), och hjälten svarar med
//   virveln (hjalte_virvel_<h>_01–04, ca 70 ms per bild, tre varv) och stav_virvel;
// - slaget (slag, mellan repliken och korten, högst ca 2 s): baronen tar sats (baronen_slag_<h>_01, 250 ms) och slår
//   (02, 8 px fram), hjälten parerar (hjalte_parad_<h>_01), gnistan (efx_gnista_01–03, 80 ms per bild) där de möts,
//   hjältens fötter + (9, −12), och klang. De står kvar så medan han läser korten. I rond 2 sveper baronen lågt i
//   stället (baronen_svep_<h>_01–02);
// - rätt kort: rond 1 snurrparaden (hjalte_snurrparad_<h>_01–04) med stav_svisch, rond 2 hoppet över svepet
//   (hjalte_hopp_<h>_01–03) och baronen snubblar, och annars bindningen (hjalte_parad_<h>_02, baronen_slag_<h>_03) med
//   pling. Sedan går hjälten fram (hjalte_steg_fram_<h>_01–02) och baronen bak (baronen_steg_bak_<h>_01–02), 12 px;
// - sista rätta kortet: Zorros avväpning (hjalte_avvapnar_<h>_01–03, avvapning), paraplyet flyger i en båge över
//   baronen (paraply_flyger_01–04) och han står med tomma händer (baronen_avvapnad_<h>_01–02). Segern (vinst) är att
//   paraplyet faller ned över honom och fäller ihop sig, och hjälten står i segerposen (hjalte_pose_<h>_01);
// - fel kort: baronens svar och pose (lev144), och sedan trycker han på (baronen_steg_fram_<h>_01–02) medan hjälten
//   backar (hjalte_steg_bak_<h>_01–02) och står i paraden;
// - ett tryck hoppar över varje rörelse (hoppaOver): då står de där rörelsen skulle sluta.

const STEG_BAK = 12; // 147.3: tre ronder à 12 px tar baronen från hällarna till domarstolpen (LASMIG_146 §1.6)
const STEG_FRAM = 6;
const TOMGANG_MS = 500;
const BILD_MS = 150;
const GARDE_MS = 400;
const ANDAS_MS = 600;
const PARAD_PAUS = 300;
const AVSTAND = 40;

export class BaronMark {
  /**
   * @param {any} scen rummet (Rum)
   * @param {{ x: number, y: number }} hjalte hjältens fötter
   * @param {number} [minY] så högt han kan backa (rummets övre kant)
   */
  constructor(scen, hjalte, minY = 24) {
    this.scen = scen;
    /** fäktningens figur (testerna ser vilken figur duellen har) */
    this.slag = 'faktning';
    /** @type {any[]} */ this.timrar = [];
    /** @type {any} */ this.loop = null;
    /** @type {any} gråboxens paraply när Stils bilder saknas */
    this.paraply = null;
    /** @type {any} Herr Skata som domare på skylten */
    this.skata = null;
    /** @type {any} */ this.skataLoop = null;
    /** har han kravlat ut och bugat (då står rummets baron kvar med hatten på sned) */
    this.bugat = false;
    /** felen räknas: var tredje snubblar han på sin finte */
    this.fel_ = 0;
    /** @type {any} hjälten andas i garde */ this.andas = null;
    /** @type {any[]} gnistor och paraplyet i luften (147.3) */ this.effekter = [];
    /** @type {{ i: number, sista: boolean } | null} ronden just nu (spel.js sätter den före skrytet) */ this.rondNu = null;
    /** @type {(() => void) | null} där rörelsen slutar, när ett tryck hoppar över den */ this.slutLage = null;
    // Stils fäktbilder (lev139): från sidan, öster om hjälten
    this.sida = this.har('baronen_faktning_utfall_vanster_01');
    // lev146: slag mot parad med stegen fram och bak; lev146b: Zorros och jedins rörelser
    this.nya = this.sida && this.har('baronen_slag_vanster_01') && this.hjalteHar('hjalte_parad_hoger_01');
    this.zorro = this.nya && this.har('baronen_flourish_vanster_01') && this.hjalteHar('hjalte_virvel_hoger_01');
    const bredd = scen.storlek?.bredd ?? 320;
    if (this.sida) {
      this.minFot = 0;
      this.fot = Math.round(hjalte.y);
      // tre steg bakåt ska rymmas i rummet
      this.x = Math.min(bredd - 24 - 3 * STEG_BAK, Math.round(hjalte.x + AVSTAND));
      this.img = scen.add.image(this.x, this.fot, 'baronen', 'baronen_faktning_bugar_vanster_01').setOrigin(0.5, 1);
    } else {
      this.minFot = minY + 24;
      // fötterna ca 40 px ovanför hjälten, men aldrig så högt att tre steg bakåt hamnar utanför rummet
      this.fot = Math.max(this.minFot + 3 * STEG_BAK, Math.round(hjalte.y - 40));
      this.x = Math.round(hjalte.x);
      this.img = scen.add.image(this.x, this.fot, 'baronen', this.ram('grund', 1)).setOrigin(0.5, 1);
    }
    this.img.fot = this.fot;
    scen.lagerFigurer.add(this.img);
    // 146.4: hjälten följer efter vid rätt kort och backar vid fel. hx är där han ska stå (gäller direkt, som x),
    // och han går aldrig längre bak än en bit väster om där han började
    /** @type {{ x: number } | null} */ this.hjalteTween = null;
    this.hx = Math.round(hjalte.x); this.hxMin = this.hx - 2 * STEG_FRAM;
    // rummets egen baron (baronen_molnkant) göms medan fäktningen pågår, så att det aldrig står två
    /** @type {any} */
    this.rumsBaron = this.sida ? [...(scen.ritade?.entries?.() ?? [])].find(([id, r]) => id.startsWith('baronen') && r?.visible)?.[1] ?? null : null;
    this.rumsBaron?.setVisible(false);
    if (this.sida) {
      // båda hälsar innan första skrytet: hjälten med staven, baronen med en bugning
      this.visaNamn('baronen_faktning_bugar_vanster_01');
      this.sen(400, () => this.visaNamn('baronen_faktning_bugar_vanster_02'));
      this.halsar(0);
      this.sen(1000, () => this.tomgang());
      this.domare();
      scen.regiLogg?.push('faktning_borjar');
    } else this.tomgang();
    scen.smutsig = true;
  }

  /** @param {string} namn */
  hjalteHar(namn) { return this.scen.textures.exists('hjalte') && this.scen.textures.get('hjalte').has(namn); }

  /** @param {string} namn */
  har(namn) { return this.scen.textures.exists('baronen') && this.scen.textures.get('baronen').has(namn); }

  /** Gångbilden när Stils fäktbilder saknas. @param {string} lage @param {number} nr */
  ram(lage, nr) {
    const n = `baronen_faktar_${lage}_${String(nr).padStart(2, '0')}`;
    if (this.har(n)) return n;
    return `baronen_ga_ner_0${lage === 'fram' || lage === 'backar' ? 1 + (nr % 2) * 2 : 1}`;
  }

  /** @param {string} namn */
  visaNamn(namn) { if (this.img.active && this.har(namn)) { this.img.setFrame(namn); this.scen.smutsig = true; } }

  /** @param {string} lage @param {number} nr */
  visa(lage, nr) { if (this.img.active) { this.img.setFrame(this.ram(lage, nr)); this.scen.smutsig = true; } }

  /** Hjältens pose om ms (null = som vanligt). @param {string | null} bild @param {number} ms */
  hjaltePose(bild, ms) {
    const t = this.scen.time.delayedCall(ms, () => { this.timrar = this.timrar.filter((x) => x !== t); this.scen.sattPose?.(bild); });
    this.timrar.push(t);
  }

  /** Hjälten hälsar med staven (01–03, ca 250 ms per bild) och går sedan i garde. @param {number} ms */
  halsar(ms) {
    const b = ['hjalte_halsar_hoger_01', 'hjalte_halsar_hoger_02', 'hjalte_halsar_hoger_03'];
    if (!this.scen.textures.get('hjalte')?.has?.(b[0])) { this.hjaltePose('hjalte_bugar_hoger_01', ms); this.hjaltePose('hjalte_bugar_hoger_02', ms + 350); this.hjaltePose(null, ms + 900); return; }
    this.stoppaAndas();
    b.forEach((n, i) => this.hjaltePose(n, ms + i * 250));
    const t = this.scen.time.delayedCall(ms + 800, () => { this.timrar = this.timrar.filter((x) => x !== t); this.garde(); });
    this.timrar.push(t);
    this.scen.regiLogg?.push('hjalten_halsar');
  }

  /** Hjälten i garde: han andas en pixel (hjalte_garde_<h>_01–02, ca 600 ms). */
  garde() {
    this.stoppaAndas();
    if (!this.scen.textures.get('hjalte')?.has?.('hjalte_garde_hoger_01')) { this.scen.sattPose?.(null); return; }
    let i = 0;
    const steg = () => { this.scen.sattPose?.(`hjalte_garde_hoger_0${1 + (i++ % 2)}`); this.andas = this.scen.time.delayedCall(ANDAS_MS, () => { if (this.img.active) steg(); }); };
    steg();
  }

  stoppaAndas() { if (this.andas) this.scen.time.removeEvent(this.andas); this.andas = null; }

  /** En följd av bilder, en gång, med ms per bild. @param {string[]} namn @param {number} ms @param {number} [fran] */
  folj(namn, ms, fran = 0) { namn.forEach((n, i) => this.sen(fran + i * ms, () => this.visaNamn(n))); return fran + namn.length * ms; }

  /** @param {number} ms @param {() => void} f */
  sen(ms, f) { const t = this.scen.time.delayedCall(ms, () => { this.timrar = this.timrar.filter((x) => x !== t); if (this.img.active) f(); }); this.timrar.push(t); }

  /** Herr Skata sitter på skylten och lyfter en vinge som en domare (lev139). */
  domare() {
    const s = this.scen.ruta?.('skylt_baronens_dal');
    const tex = this.scen.textures.exists('herr_skata') ? this.scen.textures.get('herr_skata') : null;
    if (!s || !tex?.has('herr_skata_domare_vanster_01')) return;
    // 144.3 (lev143): fötterna på brädans överkant, punkten regi_domare i kartan (556, 31), annars skyltens överkant
    const p = this.scen.regiPunkter?.domare ?? this.scen.regiPunkter?.regi_domare; // karta.js tar bort regi_ (148)
    this.skata = this.scen.add.image(Math.round(p?.x ?? s.x + s.b / 2), Math.round(p?.y ?? s.y), 'herr_skata', 'herr_skata_domare_vanster_01').setOrigin(0.5, 1);
    this.skata.fot = s.y + s.h + 1;
    this.scen.lagerFigurer.add(this.skata);
    let i = 0;
    const steg = () => {
      if (!this.skata?.active) return;
      this.skata.setFrame(`herr_skata_domare_vanster_0${1 + (i++ % 2)}`); this.scen.smutsig = true;
      this.skataLoop = this.scen.time.delayedCall(i % 2 ? 900 : 1400, steg);
    };
    steg();
  }

  stoppa() {
    if (this.loop) this.scen.time.removeEvent(this.loop); this.loop = null;
    for (const t of this.timrar) this.scen.time.removeEvent(t); this.timrar = [];
    this.scen.tweens.killTweensOf(this.img);
    if (this.hjalteTween) { this.scen.tweens.killTweensOf(this.hjalteTween); this.hjalteTween = null; this.satHjalteX(this.hx); }
    if (this.sida) { this.img.x = this.x; } else this.img.y = this.fot;
    this.img.fot = this.fot;
    if (!this.sida) this.scen.sattPose?.(null);
    for (const e of this.effekter) { this.scen.tweens.killTweensOf(e); e.destroy(); } this.effekter = [];
  }

  /** 147.3: ett tryck hoppade över rörelsen. De står där den skulle sluta. */
  hoppaOver() {
    const slut = this.slutLage; this.slutLage = null;
    this.stoppa();
    if (slut) slut(); else this.tomgang();
    this.scen.regiLogg?.push('faktning_hoppade_over');
    this.scen.smutsig = true;
  }

  /** Hjältens bilder i följd, med ms per bild (Stils bilder åt höger). @param {string[]} namn @param {number} ms @param {number} fran */
  hjalteFolj(namn, ms, fran) { namn.forEach((n, i) => this.hjaltePose(n, fran + i * ms)); return fran + namn.length * ms; }

  /** @param {string} namn @param {number} ms */
  ljud(namn, ms) { this.sen(ms, () => this.scen.b?.ljud?.spela(namn)); }

  /** Den vita gnistan där paraplyet möter staven: hjältens fötter + (9, −12), 80 ms per bild (LASMIG_146 §1). */
  gnista() {
    const tex = this.scen.textures.exists('effekter') ? this.scen.textures.get('effekter') : null;
    const p = this.scen.pos;
    if (!tex?.has('efx_gnista_01') || !p) return;
    const g = this.scen.add.image(Math.round(p.x + 9), Math.round(p.y - 12), 'effekter', 'efx_gnista_01').setOrigin(0.5, 0.5);
    g.fot = p.y + 2; this.scen.lagerFigurer.add(g); this.effekter.push(g);
    ['efx_gnista_02', 'efx_gnista_03'].forEach((n, i) => this.sen(80 * (i + 1), () => { if (g.active) { g.setFrame(n); this.scen.smutsig = true; } }));
    this.sen(240, () => { this.effekter = this.effekter.filter((x) => x !== g); g.destroy(); this.scen.smutsig = true; });
    this.scen.regiLogg?.push('gnista');
  }

  /**
   * 147.3: slaget mellan repliken och korten (slagRond: `slag` är figurens sort). Rond 2 (i 1) med lev146b: det låga svepet. Annars tar baronen sats och
   * slår, hjälten parerar, gnistan och klang. De står kvar så medan han läser. @param {number} i @param {boolean} sista
   * @returns {number} hur länge det tar (0 utan Stils bilder)
   */
  slagRond(i, sista) {
    if (!this.nya) return 0;
    this.stoppa(); this.stoppaAndas();
    this.rondNu = { i, sista };
    if (this.zorro && i === 1 && !sista) {
      this.folj(['baronen_svep_vanster_01', 'baronen_svep_vanster_02'], 250);
      this.slutLage = () => { this.visaNamn('baronen_svep_vanster_02'); this.scen.sattPose?.('hjalte_garde_hoger_01'); };
      this.scen.regiLogg?.push('baronen_svep');
      return 700;
    }
    this.visaNamn('baronen_slag_vanster_01');
    this.sen(250, () => { this.visaNamn('baronen_slag_vanster_02'); this.gnista(); });
    this.klivFram(this.x - 8, 120, 250);
    this.hjaltePose('hjalte_parad_hoger_01', 250);
    this.ljud('klang', 250);
    this.slutLage = () => { this.visaNamn('baronen_slag_vanster_02'); this.img.x = this.x - 8; this.scen.sattPose?.('hjalte_parad_hoger_01'); };
    this.scen.regiLogg?.push('baronen_slag'); this.scen.regiLogg?.push('hjalten_parerar');
    return 250 + 240 + 400;
  }

  /**
   * Stegen efter en rond: hjälten fram och baronen bak (rätt), eller tvärtom (fel), 2 bilder à 150 ms. Stället gäller
   * direkt (ga och hjalteKliv). @param {number} dx baronens steg (+ bak) @param {number} fran @returns {number}
   */
  steg(dx, fran) {
    const bak = dx > 0;
    this.folj(bak ? ['baronen_steg_bak_vanster_01', 'baronen_steg_bak_vanster_02'] : ['baronen_steg_fram_vanster_01', 'baronen_steg_fram_vanster_02'], 150, fran);
    this.hjalteFolj(bak ? ['hjalte_steg_fram_hoger_01', 'hjalte_steg_fram_hoger_02'] : ['hjalte_steg_bak_hoger_01', 'hjalte_steg_bak_hoger_02'], 150, fran);
    const x0 = this.x;
    this.ga(this.x + dx, 300, fran);
    this.hjalteKliv(this.x - x0, 300, fran);
    this.scen.regiLogg?.push(bak ? 'baronen_backar' : 'baronen_tar_ett_steg_fram');
    return fran + 300;
  }

  /** @param {string} lage @param {number} ms */
  slinga(lage, ms) {
    if (this.loop) this.scen.time.removeEvent(this.loop);
    let i = 0;
    const steg = () => { this.visa(lage, 1 + (i++ % 2)); this.loop = this.scen.time.delayedCall(ms, () => { if (this.img.active) steg(); }); };
    steg();
  }

  /** En följd av Stils bilder som går runt. @param {string[]} namn @param {number} ms */
  slingaNamn(namn, ms) {
    if (this.loop) this.scen.time.removeEvent(this.loop);
    let i = 0;
    const steg = () => { this.visaNamn(namn[i++ % namn.length]); this.loop = this.scen.time.delayedCall(ms, () => { if (this.img.active) steg(); }); };
    steg();
  }

  tomgang() {
    if (this.sida) {
      // båda i garde: baronen gungar i sin en garde (lev144), annars står han i utfallets första bild (lev139)
      if (this.har('baronen_garde_vanster_01')) this.slingaNamn(['baronen_garde_vanster_01', 'baronen_garde_vanster_02'], GARDE_MS);
      else { if (this.loop) this.scen.time.removeEvent(this.loop); this.loop = null; this.visaNamn('baronen_faktning_utfall_vanster_01'); }
      if (!this.andas) this.garde();
      return;
    }
    this.slinga('grund', TOMGANG_MS);
  }

  /** Han skryter: utfall eller snurr med paraplyet medan repliken står. @param {boolean} pa */
  ropar(pa) {
    this.stoppa();
    if (!pa) { this.tomgang(); return; }
    if (this.zorro && (this.rondNu?.i ?? 0) === 0) {
      // 147.3: rond 1, Zorros snurr med paraplyet över huvudet, och hjälten svarar med jedins virvel (tre varv)
      this.slingaNamn(['baronen_flourish_vanster_01', 'baronen_flourish_vanster_02'], 150);
      this.stoppaAndas();
      const v = ['hjalte_virvel_hoger_01', 'hjalte_virvel_hoger_02', 'hjalte_virvel_hoger_03', 'hjalte_virvel_hoger_04'];
      this.hjalteFolj([...v, ...v, ...v], 70, 300);
      this.ljud('stav_virvel', 300);
      this.sen(300 + 12 * 70 + 50, () => this.garde());
      this.scen.regiLogg?.push('baronen_flourish'); this.scen.regiLogg?.push('hjalten_virvel');
      return;
    }
    if (this.sida) {
      // skrytet: han snurrar paraplyet medan han talar, och hjälten står i garde
      this.slingaNamn(['baronen_faktning_snurrar_vanster_01', 'baronen_faktning_snurrar_vanster_02', 'baronen_faktning_snurrar_vanster_03'], 180);
      if (!this.andas) this.garde();
      this.scen.regiLogg?.push('baronen snurrar');
      return;
    }
    this.slinga('ropar', 250); this.scen.regiLogg?.push('baronen ropar');
  }

  /**
   * Han går till ett nytt ställe (x från sidan, y annars). Stället gäller direkt, så att en replik som avbryter
   * rörelsen (stoppa) ställer honom där han skulle hamna. @param {number} till @param {number} ms @param {number} [vanta]
   */
  ga(till, ms, vanta = 0) {
    if (this.sida) {
      this.x = till;
      this.scen.tweens.add({ targets: this.img, x: till, duration: ms, delay: vanta, ease: 'Sine.easeOut', onUpdate: () => { this.img.x = Math.round(this.img.x); this.scen.smutsig = true; } });
      return;
    }
    this.fot = till;
    this.scen.tweens.add({ targets: this.img, y: till, duration: ms, ease: 'Sine.easeOut', onUpdate: () => { this.img.fot = this.img.y; this.scen.smutsig = true; } });
  }

  /** @param {number} x */
  satHjalteX(x) { const p = this.scen.pos; if (!p || Math.round(x) === p.x) return; p.x = Math.round(x); this.scen.placera?.(); this.scen.smutsig = true; }

  /**
   * 146.4: hjälten tar ett steg fram (dx > 0) eller bak, efter vanta ms. Stället gäller direkt, så att en replik som
   * avbryter (stoppa) ställer honom där han skulle hamna. @param {number} dx @param {number} ms @param {number} vanta
   */
  hjalteKliv(dx, ms, vanta) {
    const p = this.scen.pos; if (!p) return;
    const fran = this.hx; let till = Math.max(this.hxMin, Math.round(fran + dx));
    // 148: aldrig in i en vägg (dimman öster om hällarna). Steget kortas tills han står fritt
    const hinder = this.scen.hinder;
    if (hinder?.fri) while (till !== fran && !hinder.fri({ x: till, y: p.y })) till += till > fran ? -1 : 1;
    this.hx = till;
    if (this.hx === fran) return;
    const t = { x: fran }; this.hjalteTween = t;
    this.scen.tweens.add({ targets: t, x: this.hx, duration: ms, delay: vanta, ease: 'Sine.easeInOut', onUpdate: () => this.satHjalteX(t.x), onComplete: () => { if (this.hjalteTween === t) this.hjalteTween = null; } });
    this.scen.regiLogg?.push(dx > 0 ? 'hjalten_fram' : 'hjalten_bak');
  }

  /** Utfallets kliv: bara bilden flyttas, inte stället han står på. @param {number} till @param {number} ms @param {number} [vanta] */
  klivFram(till, ms, vanta = 0) {
    this.scen.tweens.add({ targets: this.img, x: till, duration: ms, delay: vanta, ease: 'Sine.easeOut', onUpdate: () => { this.img.x = Math.round(this.img.x); this.scen.smutsig = true; } });
  }

  /**
   * Rätt kort: hans utfall, hjälten parerar med pling, en kort paus så att paraden syns, och han backar ett steg.
   * @returns {number} hur länge det tar
   */
  ratt() {
    this.stoppa();
    if (this.nya) return this.rattNy();
    if (this.sida) {
      const bredd = this.scen.storlek?.bredd ?? 320;
      const x0 = this.x;
      // utfallet: ett kliv fram mot hjälten (bara bilden: stället han hamnar på efter backningen gäller direkt)
      this.folj(['baronen_faktning_utfall_vanster_01', 'baronen_faktning_utfall_vanster_02'], BILD_MS);
      this.klivFram(x0 - STEG_FRAM, 2 * BILD_MS);
      // paraden, med pling, och pausen
      this.stoppaAndas();
      const parad = 2 * BILD_MS;
      this.hjaltePose('hjalte_parerar_hoger_01', parad - 50); this.hjaltePose('hjalte_parerar_hoger_02', parad + 100);
      this.sen(parad, () => this.scen.b?.ljud?.spela('pling'));
      this.scen.regiLogg?.push('hjalten_parerar');
      // han backar ett steg (förbi där han stod)
      const bak = parad + 100 + PARAD_PAUS;
      this.folj(['baronen_backar_vanster_01', 'baronen_backar_vanster_02'], 200, bak);
      this.ga(Math.min(bredd - 24, x0 + STEG_BAK), 400, bak);
      this.hjalteKliv(this.x - x0, 400, bak + 100);
      this.scen.regiLogg?.push('baronen_backar');
      this.sen(bak + 450, () => { this.garde(); this.tomgang(); });
      return bak + 550;
    }
    this.slinga('backar', 150);
    this.ga(Math.max(this.minFot, this.fot - STEG_BAK), 450);
    this.scen.regiLogg?.push('baronen_backar');
    this.sen(600, () => this.tomgang());
    return 700;
  }

  /** 147.3: rätt kort med lev146 och lev146b. @returns {number} */
  rattNy() {
    this.stoppaAndas();
    const { i, sista } = this.rondNu ?? { i: 0, sista: false };
    const bredd = this.scen.storlek?.bredd ?? 320;
    const dx = Math.max(0, Math.min(bredd - 24, this.x + STEG_BAK) - this.x);
    if (sista && this.zorro) {
      // Zorros avväpning: snärten skickar upp paraplyet, och baronen står med tomma händer
      this.visaNamn('baronen_slag_vanster_03');
      this.hjalteFolj(['hjalte_avvapnar_hoger_01', 'hjalte_avvapnar_hoger_02', 'hjalte_avvapnar_hoger_03'], 150, 0);
      this.ljud('avvapning', 150);
      this.sen(300, () => { this.visaNamn('baronen_avvapnad_vanster_01'); this.paraplyFlyger(); });
      // och det sista steget: baronen backar till domarstolpen (LASMIG_146 §1.6), med tomma händer
      const slut = this.steg(dx, 700);
      this.sen(slut, () => this.visaNamn('baronen_avvapnad_vanster_02'));
      this.hjaltePose('hjalte_garde_hoger_01', slut);
      this.slutLage = () => { this.visaNamn('baronen_avvapnad_vanster_02'); this.scen.sattPose?.('hjalte_garde_hoger_01'); };
      this.scen.regiLogg?.push('hjalten_avvapnar'); this.scen.regiLogg?.push('paraply_flyger');
      return 1300;
    }
    let fran;
    if (this.zorro && i === 1) {
      // hoppet över svepet, och baronen snubblar
      this.visaNamn('baronen_svep_vanster_02');
      fran = this.hjalteFolj(['hjalte_hopp_hoger_01'], 100, 0);
      this.hjaltePose('hjalte_hopp_hoger_02', fran); this.hjaltePose('hjalte_hopp_hoger_03', fran + 250);
      this.ljud('stav_svisch', fran);
      this.folj(['baronen_snubblar_vanster_01', 'baronen_snubblar_vanster_02', 'baronen_snubblar_vanster_03'], 150, fran + 250);
      this.scen.regiLogg?.push('hjalten_hoppar'); this.scen.regiLogg?.push('baronen_snubblar');
      fran += 250 + 450;
    } else if (this.zorro && i === 0) {
      // snurrparaden, och sedan bindningen
      fran = this.hjalteFolj(['hjalte_snurrparad_hoger_01', 'hjalte_snurrparad_hoger_02', 'hjalte_snurrparad_hoger_03', 'hjalte_snurrparad_hoger_04'], 70, 0);
      this.ljud('stav_svisch', 0);
      this.hjaltePose('hjalte_parad_hoger_02', fran); this.sen(fran, () => this.visaNamn('baronen_slag_vanster_03'));
      this.ljud('pling', fran);
      this.scen.regiLogg?.push('hjalten_snurrparad');
      fran += 250;
    } else {
      // bindningen: staven sveper paraplyet uppåt
      this.hjaltePose('hjalte_parad_hoger_02', 0); this.visaNamn('baronen_slag_vanster_03');
      this.ljud('pling', 0);
      this.scen.regiLogg?.push('hjalten_binder');
      fran = 250;
    }
    const slut = this.steg(dx, fran);
    this.sen(slut + 50, () => this.tomgang());
    this.slutLage = () => this.tomgang();
    return slut + 150;
  }

  /** Paraplyet snurrar i en båge över baronen och faller (paraply_flyger_01–04, 60 ms per bild, ca 1 s). */
  paraplyFlyger() {
    const tex = this.scen.textures.exists('effekter') ? this.scen.textures.get('effekter') : null;
    if (!tex?.has('paraply_flyger_01')) return;
    const x0 = this.img.x - 16, y0 = this.fot - 20;
    const p = this.scen.add.image(x0, y0, 'effekter', 'paraply_flyger_01').setOrigin(0.5, 0.5);
    p.fot = this.fot + 2; this.scen.lagerFigurer.add(p); this.effekter.push(p);
    let n = 0;
    const snurr = this.scen.time.addEvent({ delay: 60, loop: true, callback: () => { if (p.active) { p.setFrame(`paraply_flyger_0${1 + (++n % 4)}`); this.scen.smutsig = true; } } });
    this.timrar.push(snurr);
    const t = { k: 0 };
    this.scen.tweens.add({
      targets: t, k: 1, duration: 1000, ease: 'Linear',
      onUpdate: () => { if (!p.active) return; p.x = Math.round(x0 + 16 * t.k); p.y = Math.round(y0 - 48 * Math.sin(Math.PI * t.k) - 10 * t.k); this.scen.smutsig = true; },
    });
    this.effekter.push(/** @type {any} */ ({ destroy: () => this.scen.tweens.killTweensOf(t) }));
  }

  /** Fel kort: han fintar och poserar, eller var tredje gång snubblar han och rättar hatten. Ofarligt. @returns {number} */
  fel() {
    this.stoppa();
    if (this.sida) {
      const snubblar = ++this.fel_ % 3 === 0 && this.har('baronen_snubblar_vanster_01');
      let ms;
      if (snubblar) {
        ms = this.folj(['baronen_snubblar_vanster_01', 'baronen_snubblar_vanster_02', 'baronen_snubblar_vanster_03'], BILD_MS + 50);
        ms = this.folj(['baronen_ratta_hatten_vanster_01', 'baronen_ratta_hatten_vanster_02'], 350, ms + 150);
        this.scen.regiLogg?.push('baronen_snubblar');
      } else if (this.har('baronen_finte_vanster_01')) {
        // högt, blixtsnabbt lågt, och posen mitt i utfallet står kvar en stund
        ms = this.folj(['baronen_finte_vanster_01', 'baronen_finte_vanster_02', 'baronen_finte_vanster_03'], BILD_MS) + 500;
        this.scen.regiLogg?.push('baronen_finte');
      } else {
        ms = this.folj(['baronen_poserar_vanster_01', 'baronen_poserar_vanster_02', 'baronen_poserar_vanster_03'], 250) + 100;
        this.scen.regiLogg?.push('baronen_poserar');
      }
      if (this.nya) {
        // 147.3: sedan trycker han på, och hjälten backar och står i paraden
        this.stoppaAndas();
        const slut = this.steg(-STEG_FRAM, ms);
        this.hjaltePose('hjalte_parad_hoger_01', slut);
        this.sen(slut + 400, () => this.tomgang());
        this.slutLage = () => this.tomgang();
        return slut + 450;
      }
      this.ga(this.x - STEG_FRAM, 300, 2 * BILD_MS);
      this.hjalteKliv(-STEG_FRAM, 300, 2 * BILD_MS + 50);
      this.sen(ms, () => this.tomgang());
      return ms + 100;
    }
    this.slinga('fram', 150);
    this.ga(this.fot + STEG_FRAM, 300);
    this.scen.regiLogg?.push('baronen tar ett steg fram');
    this.sen(500, () => this.tomgang());
    return 600;
  }

  /** Segern: paraplyet fäller ihop sig över honom (Stils bilder), eller vänds ut och in i gråbox. @returns {number} */
  vinst() {
    this.stoppa();
    if (this.zorro) {
      // 147.3: paraplyet faller ned över honom och fäller ihop sig, och hjälten står i segerposen
      this.stoppaAndas();
      this.folj(['paraplyet_faller_ihop_vanster_01', 'paraplyet_faller_ihop_vanster_02', 'paraplyet_faller_ihop_vanster_03'], 300, 0);
      this.ljud('plopp', 600);
      this.hjaltePose('hjalte_pose_hoger_01', 700);
      this.slutLage = () => { this.visaNamn('paraplyet_faller_ihop_vanster_03'); this.scen.sattPose?.('hjalte_pose_hoger_01'); };
      this.scen.regiLogg?.push('paraplyet_faller_ihop'); this.scen.regiLogg?.push('hjalten_segerpose');
      this.scen.smutsig = true;
      return 1300;
    }
    if (this.sida) {
      // den sista paraden: hans utfall, hjälten parerar, och paraplyet fäller ihop sig över honom
      this.stoppaAndas();
      this.folj(['baronen_faktning_utfall_vanster_01', 'baronen_faktning_utfall_vanster_02'], BILD_MS);
      this.ga(this.x - STEG_FRAM, 2 * BILD_MS);
      const parad = 2 * BILD_MS;
      this.hjaltePose('hjalte_parerar_hoger_01', parad - 50); this.hjaltePose('hjalte_parerar_hoger_02', parad + 100);
      this.sen(parad, () => this.scen.b?.ljud?.spela('pling'));
      const ihop = parad + 100 + PARAD_PAUS;
      this.folj(['paraplyet_faller_ihop_vanster_01', 'paraplyet_faller_ihop_vanster_02', 'paraplyet_faller_ihop_vanster_03'], 300, ihop);
      this.sen(ihop + 600, () => this.scen.b?.ljud?.spela('plopp'));
      this.sen(ihop + 700, () => this.garde());
      this.scen.regiLogg?.push('hjalten_parerar'); this.scen.regiLogg?.push('paraplyet_faller_ihop');
      this.scen.smutsig = true;
      return ihop + 1200;
    }
    if (this.har('baronen_faktar_utochin_01')) this.slinga('utochin', 200);
    else {
      const g = this.scen.add.graphics();
      g.fillStyle(0xf28c28, 1).fillTriangle(this.x + 4, this.fot - 30, this.x + 18, this.fot - 30, this.x + 11, this.fot - 18);
      g.fillStyle(0xffffff, 1).fillRect(this.x + 10, this.fot - 30, 2, 12);
      this.scen.lagerFigurer.add(g); this.paraply = g;
    }
    this.scen.b?.ljud?.spela('plopp');
    this.scen.regiLogg?.push('paraplyet ut och in');
    this.scen.smutsig = true;
    return 1200;
  }

  /** Efter segern (mellanscenen baronen_bugar): han kravlar ut med hatten på sned och bugar ändå. @returns {number} */
  kravlarUt() {
    if (!this.sida) return 0;
    this.stoppa();
    this.visaNamn('baronen_kravlar_ut_vanster_01');
    this.sen(400, () => this.visaNamn('baronen_kravlar_ut_vanster_02'));
    this.sen(900, () => this.visaNamn('baronen_bugar_sned_vanster_01'));
    this.scen.regiLogg?.push('baronen_bugar');
    // och sist hälsar hjälten, som när de började
    this.halsar(1400);
    this.bugat = true;
    return 2400;
  }

  taBort() {
    this.stoppa();
    this.hjalteTween = null;
    // 148: efter fäktningen står hjälten alltid fritt, så att han kan gå vidare
    const p = this.scen.pos, h = this.scen.hinder;
    if (p && h?.fri && !h.fri(p)) { const q = h.narmasteFria(p); this.satHjalteX(q.x); p.y = q.y; this.scen.placera?.(); this.scen.regiLogg?.push('hjalten_flyttad_ur_hinder'); }
    this.stoppaAndas(); this.scen.sattPose?.(null);
    this.paraply?.destroy(); this.paraply = null;
    if (this.skataLoop) this.scen.time.removeEvent(this.skataLoop); this.skataLoop = null;
    this.skata?.destroy(); this.skata = null;
    // rummets baron tar över där fäktningens stod (fötterna på samma ställe), med hatten på sned om han har bugat
    const r = this.rumsBaron;
    if (r?.active) {
      r.setPosition(Math.round(this.img.x + (r.originX - 0.5) * r.displayWidth), Math.round(this.img.y + (r.originY - 1) * r.displayHeight));
      if (r.fot !== undefined) r.fot = this.img.y;
      if (this.bugat && r.texture?.key === 'baronen' && this.har('baronen_bugar_sned_vanster_01')) r.setFrame('baronen_bugar_sned_vanster_01');
      r.setVisible(true);
    }
    this.rumsBaron = null;
    this.img.destroy();
    this.scen.smutsig = true;
  }
}
