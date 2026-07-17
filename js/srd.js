/* SRD 5.1 data (CC-BY-4.0, Wizards of the Coast) — curated, compact subset.
   Monster stat fields:
     name, cr, size (1=med/sm .. 4=gargantuan), type, ac, hp, speed(ft),
     dexMod (initiative modifier), atk (attacks/turn), dmg (avg dmg/hit),
     dmgDice (dice notation rolled per hit, e.g. "1d6+2"; dmg is its average),
     toHit (attack bonus), legend (legendary actions/round), tags
     abil  : [STR,DEX,CON,INT,WIS,CHA] ability scores
     save  : ability keys with saving-throw proficiency, e.g. ["dex","con"]
     resist/immune/vuln : damage types (see DAMAGE_TYPES)
     condImm: conditions the creature is immune to
     senses: { darkvision, blindsight, tremorsense, truesight } in feet
     speeds: extra movement modes { fly, swim, climb, burrow } in feet
   Spell fields:
     name, level, school, range(ft; 0=self, 5=touch), duration(rounds; 0=instant,
     -1=until dispelled / long), conc (concentration), save (ability|null),
     dmg (avg, optional), dice (dice notation rolled for damage, e.g. "8d6"; dmg
     is its average), type (damage type, optional), applies (condition|null), text */

const SRD = {
  monsters: [
    // name, cr, size, type, ac, hp, speed, dexMod, atk, dmg, toHit, legend, abil[STR,DEX,CON,INT,WIS,CHA]
    { name:"Goblin",              cr:"1/4", size:1, type:"humanoid",    ac:15, hp:7,   speed:30, dexMod:2, atk:1, dmg:5,  dmgDice:"1d6+2", toHit:4, legend:0, abil:[8,14,10,10,8,8],    senses:{darkvision:60}, tags:["scout","nimble escape"] },
    { name:"Kobold",              cr:"1/8", size:1, type:"humanoid",    ac:12, hp:5,   speed:30, dexMod:2, atk:1, dmg:4,  dmgDice:"1d4+2", toHit:4, legend:0, abil:[7,15,9,8,7,8],      senses:{darkvision:60}, tags:["pack tactics"] },
    { name:"Bandit",              cr:"1/8", size:1, type:"humanoid",    ac:12, hp:11,  speed:30, dexMod:1, atk:1, dmg:4,  dmgDice:"1d6+1", toHit:3, legend:0, abil:[11,12,12,10,10,10], tags:[] },
    { name:"Bandit Captain",      cr:"2",   size:1, type:"humanoid",    ac:15, hp:65,  speed:30, dexMod:3, atk:3, dmg:6,  dmgDice:"1d6+3", toHit:5, legend:0, abil:[15,16,14,14,11,14], save:["str","dex","wis"], tags:["multiattack","parry"] },
    { name:"Skeleton",            cr:"1/4", size:1, type:"undead",      ac:13, hp:13,  speed:30, dexMod:2, atk:1, dmg:5,  dmgDice:"1d6+2", toHit:4, legend:0, abil:[10,14,15,6,8,5],    vuln:["bludgeoning"], immune:["poison"], condImm:["exhaustion","poisoned"], senses:{darkvision:60}, tags:["vuln. bludgeoning"] },
    { name:"Zombie",              cr:"1/4", size:1, type:"undead",      ac:8,  hp:22,  speed:20, dexMod:-2,atk:1, dmg:4,  dmgDice:"1d6+1", toHit:3, legend:0, abil:[13,6,16,3,6,5],     save:["wis"], immune:["poison"], condImm:["poisoned"], senses:{darkvision:60}, tags:["undead fortitude"] },
    { name:"Orc",                 cr:"1/2", size:1, type:"humanoid",    ac:13, hp:15,  speed:30, dexMod:1, atk:1, dmg:9,  dmgDice:"1d12+3", toHit:5, legend:0, abil:[16,12,16,7,11,10],  senses:{darkvision:60}, tags:["aggressive"] },
    { name:"Hobgoblin",           cr:"1/2", size:1, type:"humanoid",    ac:18, hp:11,  speed:30, dexMod:1, atk:1, dmg:6,  dmgDice:"1d8+1", toHit:3, legend:0, abil:[13,12,12,10,10,9],  senses:{darkvision:60}, tags:["martial advantage"] },
    { name:"Wolf",                cr:"1/4", size:1, type:"beast",       ac:13, hp:11,  speed:40, dexMod:2, atk:1, dmg:7,  dmgDice:"2d4+2", toHit:4, legend:0, abil:[12,15,12,3,12,6],   tags:["pack tactics","knockdown"] },
    { name:"Dire Wolf",           cr:"1",   size:2, type:"beast",       ac:14, hp:37,  speed:50, dexMod:2, atk:1, dmg:10, dmgDice:"2d6+3", toHit:5, legend:0, abil:[17,15,15,3,12,7],   tags:["pack tactics","knockdown"] },
    { name:"Giant Spider",        cr:"1",   size:2, type:"beast",       ac:14, hp:26,  speed:30, dexMod:3, atk:1, dmg:9,  dmgDice:"1d8+3", toHit:5, legend:0, abil:[14,16,12,2,11,4],   senses:{blindsight:10,darkvision:60}, speeds:{climb:30}, tags:["web","poison"] },
    { name:"Ghoul",               cr:"1",   size:1, type:"undead",      ac:12, hp:22,  speed:30, dexMod:2, atk:2, dmg:5,  dmgDice:"2d4+2", toHit:4, legend:0, abil:[13,15,10,7,10,6],   immune:["poison"], condImm:["charmed","exhaustion","poisoned"], senses:{darkvision:60}, tags:["paralyzing claws"] },
    { name:"Ogre",                cr:"2",   size:2, type:"giant",       ac:11, hp:59,  speed:40, dexMod:-1,atk:1, dmg:13, dmgDice:"2d8+4", toHit:6, legend:0, abil:[19,8,16,5,7,7],     senses:{darkvision:60}, tags:["greatclub"] },
    { name:"Owlbear",             cr:"3",   size:2, type:"monstrosity", ac:13, hp:59,  speed:40, dexMod:1, atk:2, dmg:11, dmgDice:"2d6+5", toHit:7, legend:0, abil:[20,12,17,3,12,7],   senses:{darkvision:60}, tags:["multiattack"] },
    { name:"Gnoll Pack Lord",     cr:"2",   size:1, type:"humanoid",    ac:15, hp:49,  speed:30, dexMod:2, atk:2, dmg:7,  dmgDice:"1d6+3", toHit:4, legend:0, abil:[16,14,14,8,11,9],   senses:{darkvision:60}, tags:["incite rampage"] },
    { name:"Veteran",             cr:"3",   size:1, type:"humanoid",    ac:17, hp:58,  speed:30, dexMod:1, atk:2, dmg:8,  dmgDice:"1d8+3", toHit:5, legend:0, abil:[16,13,14,10,11,10], tags:["multiattack"] },
    { name:"Mage",                cr:"6",   size:1, type:"humanoid",    ac:12, hp:40,  speed:30, dexMod:2, atk:1, dmg:10, toHit:6, legend:0, abil:[9,14,11,17,12,11],  save:["int","wis"], spellDc:14, tags:["spellcaster"], caster:true },
    { name:"Priest",              cr:"2",   size:1, type:"humanoid",    ac:13, hp:27,  speed:30, dexMod:0, atk:1, dmg:5,  toHit:2, legend:0, abil:[16,10,13,13,16,13], spellDc:13, tags:["spellcaster"], caster:true },
    { name:"Cult Fanatic",        cr:"2",   size:1, type:"humanoid",    ac:13, hp:33,  speed:30, dexMod:2, atk:2, dmg:5,  toHit:4, legend:0, abil:[11,14,12,10,13,14], spellDc:11, tags:["spellcaster"], caster:true },
    { name:"Ettin",               cr:"4",   size:2, type:"giant",       ac:12, hp:85,  speed:40, dexMod:-1,atk:2, dmg:14, dmgDice:"2d8+5", toHit:7, legend:0, abil:[21,8,17,6,10,8],    senses:{darkvision:60}, tags:["two heads"] },
    { name:"Troll",               cr:"5",   size:2, type:"giant",       ac:15, hp:84,  speed:30, dexMod:1, atk:3, dmg:9,  dmgDice:"1d8+4", toHit:7, legend:0, abil:[18,13,20,7,9,7],    senses:{darkvision:60}, tags:["regeneration"] },
    { name:"Hill Giant",          cr:"5",   size:3, type:"giant",       ac:13, hp:105, speed:40, dexMod:-1,atk:2, dmg:18, dmgDice:"3d8+5", toHit:8, legend:0, abil:[21,8,19,5,9,6],     tags:["multiattack"] },
    { name:"Wight",               cr:"3",   size:1, type:"undead",      ac:14, hp:45,  speed:30, dexMod:2, atk:2, dmg:7,  dmgDice:"1d8+2", toHit:4, legend:0, abil:[15,14,16,10,13,15], resist:["necrotic"], immune:["poison"], condImm:["exhaustion","poisoned"], senses:{darkvision:60}, tags:["life drain"] },
    { name:"Basilisk",            cr:"3",   size:1, type:"monstrosity", ac:15, hp:52,  speed:20, dexMod:0, atk:1, dmg:11, dmgDice:"2d6+3", toHit:5, legend:0, abil:[16,8,15,2,8,7],     senses:{darkvision:60}, tags:["petrifying gaze"] },
    { name:"Manticore",           cr:"3",   size:2, type:"monstrosity", ac:14, hp:68,  speed:50, dexMod:3, atk:3, dmg:7,  dmgDice:"1d8+3", toHit:5, legend:0, abil:[17,16,17,7,12,8],   senses:{darkvision:60}, speeds:{fly:50}, tags:["tail spikes","fly"] },
    { name:"Wyvern",              cr:"6",   size:3, type:"dragon",      ac:13, hp:110, speed:20, dexMod:0, atk:2, dmg:13, dmgDice:"2d8+4", toHit:7, legend:0, abil:[19,10,16,5,12,6],   senses:{darkvision:60}, speeds:{fly:80}, tags:["poison sting","fly"] },
    { name:"Vampire Spawn",       cr:"5",   size:1, type:"undead",      ac:15, hp:82,  speed:30, dexMod:3, atk:2, dmg:8,  dmgDice:"2d4+3", toHit:6, legend:0, abil:[16,16,16,11,10,12], save:["dex","wis"], resist:["necrotic"], senses:{darkvision:60}, tags:["regeneration"] },
    { name:"Young Green Dragon",  cr:"8",   size:3, type:"dragon",      ac:18, hp:136, speed:40, dexMod:1, atk:3, dmg:12, dmgDice:"2d6+4", toHit:7, legend:0, abil:[19,12,17,16,13,15], save:["dex","con","wis","cha"], immune:["poison"], condImm:["poisoned"], senses:{blindsight:30,darkvision:120}, speeds:{fly:80,swim:40}, tags:["poison breath","fly"] },
    { name:"Wraith",              cr:"5",   size:1, type:"undead",      ac:13, hp:67,  speed:0,  dexMod:3, atk:1, dmg:21, dmgDice:"4d8+3", toHit:6, legend:0, abil:[6,16,16,12,14,15],  resist:["acid","cold","fire","lightning","thunder"], immune:["necrotic","poison"], condImm:["charmed","exhaustion","grappled","paralyzed","petrified","poisoned","prone","restrained"], senses:{darkvision:60}, speeds:{fly:60}, tags:["life drain","incorporeal"] },
    // legendary creatures
    { name:"Adult Red Dragon",    cr:"17",  size:4, type:"dragon",      ac:19, hp:256, speed:40, dexMod:0, atk:3, dmg:18, dmgDice:"2d8+8", toHit:14,legend:3, abil:[27,10,25,16,13,21], save:["dex","con","wis","cha"], immune:["fire"], senses:{blindsight:60,darkvision:120}, speeds:{fly:80,climb:40}, tags:["fire breath","fly","frightful"] },
    { name:"Lich",                cr:"21",  size:1, type:"undead",      ac:17, hp:135, speed:30, dexMod:3, atk:1, dmg:10, toHit:12,legend:3, abil:[11,16,16,20,14,16], save:["con","int","wis"], spellDc:20, resist:["cold","lightning","necrotic"], immune:["poison"], condImm:["charmed","exhaustion","frightened","paralyzed","poisoned"], senses:{truesight:120}, tags:["spellcaster","paralyzing touch"], caster:true },
    { name:"Beholder",            cr:"13",  size:2, type:"aberration",  ac:18, hp:180, speed:0,  dexMod:2, atk:1, dmg:16, toHit:5, legend:3, abil:[10,14,18,17,15,17], save:["int","wis","cha"], condImm:["prone"], senses:{darkvision:120}, speeds:{fly:20}, tags:["eye rays","antimagic cone"] },
    { name:"Vampire",             cr:"13",  size:1, type:"undead",      ac:16, hp:144, speed:30, dexMod:4, atk:2, dmg:8,  dmgDice:"1d8+4", toHit:9, legend:3, abil:[18,18,18,17,15,18], save:["dex","wis","cha"], resist:["necrotic"], senses:{darkvision:120}, speeds:{climb:30}, tags:["charm","regeneration"] },
  ],

  spells: [
    // name, level, school, range, duration(rounds), conc, save, dmg, type, applies, text
    { name:"Fire Bolt",         level:0, school:"evocation",    range:120, duration:0,  conc:false, save:null,  dmg:5.5,  dice:"1d10",  type:"fire",      applies:null,          text:"Ranged spell attack, 1d10 fire." },
    { name:"Eldritch Blast",    level:0, school:"evocation",    range:120, duration:0,  conc:false, save:null,  dmg:5.5,  dice:"1d10",  type:"force",     applies:null,          text:"Ranged spell attack, 1d10 force (more beams at higher level)." },
    { name:"Sacred Flame",      level:0, school:"evocation",    range:60,  duration:0,  conc:false, save:"dex", dmg:4.5,  dice:"1d8",   type:"radiant",   applies:null,          text:"Dex save or 1d8 radiant; ignores cover." },
    { name:"Magic Missile",     level:1, school:"evocation",    range:120, duration:0,  conc:false, save:null,  dmg:10.5, dice:"3d4+3", type:"force",     applies:null,          text:"Three darts, 1d4+1 force each, auto-hit." },
    { name:"Healing Word",      level:1, school:"evocation",    range:60,  duration:0,  conc:false, save:null,  dmg:0,    type:null,        applies:null,          text:"Bonus action, heal 1d4+mod at range." },
    { name:"Cure Wounds",       level:1, school:"evocation",    range:5,   duration:0,  conc:false, save:null,  dmg:0,    type:null,        applies:null,          text:"Touch, heal 1d8+mod." },
    { name:"Shield",            level:1, school:"abjuration",   range:0,   duration:1,  conc:false, save:null,  dmg:0,    type:null,        applies:null,          text:"Reaction, +5 AC until start of your next turn." },
    { name:"Bless",             level:1, school:"enchantment",  range:30,  duration:10, conc:true,  save:null,  dmg:0,    type:null,        applies:"blessed",     text:"Up to 3 creatures add 1d4 to attacks & saves." },
    { name:"Faerie Fire",       level:1, school:"evocation",    range:60,  duration:10, conc:true,  save:"dex", dmg:0,    type:null,        applies:"outlined",    area:{shape:"cube",size:20},   text:"Dex save or outlined: attackers gain advantage." },
    { name:"Sleep",             level:1, school:"enchantment",  range:90,  duration:10, conc:false, save:null,  dmg:0,    type:null,        applies:"unconscious", area:{shape:"circle",size:20}, text:"5d8 HP of creatures fall unconscious (no save)." },
    { name:"Hold Person",       level:2, school:"enchantment",  range:60,  duration:10, conc:true,  save:"wis", dmg:0,    type:null,        applies:"paralyzed",   text:"Wis save or paralyzed; repeats save each turn." },
    { name:"Scorching Ray",     level:2, school:"evocation",    range:120, duration:0,  conc:false, save:null,  dmg:21,   dice:"6d6",   type:"fire",      applies:null,          text:"Three rays, 2d6 fire each (spell attacks)." },
    { name:"Web",               level:2, school:"conjuration",  range:60,  duration:10, conc:true,  save:"dex", dmg:0,    type:null,        applies:"restrained",  area:{shape:"cube",size:20},   text:"20-ft cube of webs; Dex save or restrained." },
    { name:"Misty Step",        level:2, school:"conjuration",  range:0,   duration:0,  conc:false, save:null,  dmg:0,    type:null,        applies:null,          text:"Bonus action, teleport 30 ft." },
    { name:"Spiritual Weapon",  level:2, school:"evocation",    range:60,  duration:10, conc:false, save:null,  dmg:9,    dice:"1d8+4", type:"force",     applies:null,          text:"Bonus-action floating weapon, 1d8+mod force." },
    { name:"Fireball",          level:3, school:"evocation",    range:150, duration:0,  conc:false, save:"dex", dmg:28,   dice:"8d6",   type:"fire",      applies:null,          area:{shape:"circle",size:20}, text:"20-ft radius, 8d6 fire, Dex save for half." },
    { name:"Lightning Bolt",    level:3, school:"evocation",    range:100, duration:0,  conc:false, save:"dex", dmg:28,   dice:"8d6",   type:"lightning", applies:null,          area:{shape:"line",size:100},  text:"100-ft line, 8d6 lightning, Dex save for half." },
    { name:"Counterspell",      level:3, school:"abjuration",   range:60,  duration:0,  conc:false, save:null,  dmg:0,    type:null,        applies:null,          text:"Reaction, interrupts a spell (auto ≤3rd level)." },
    { name:"Fear",              level:3, school:"illusion",     range:0,   duration:10, conc:true,  save:"wis", dmg:0,    type:null,        applies:"frightened",  text:"30-ft cone; Wis save or drop item & flee." },
    { name:"Haste",             level:3, school:"transmutation",range:30,  duration:10, conc:true,  save:null,  dmg:0,    type:null,        applies:"hasted",      text:"+2 AC, double speed, extra action for one creature." },
    { name:"Slow",              level:3, school:"transmutation",range:120, duration:10, conc:true,  save:"wis", dmg:0,    type:null,        applies:"slowed",      text:"Up to 6 creatures; Wis save or halved speed & actions." },
    { name:"Wall of Fire",      level:4, school:"evocation",    range:120, duration:10, conc:true,  save:"dex", dmg:18,   dice:"5d8",   type:"fire",      applies:null,          area:{shape:"line",size:60},   text:"Wall dealing 5d8 fire; Dex save for half." },
    { name:"Polymorph",         level:4, school:"transmutation",range:60,  duration:10, conc:true,  save:"wis", dmg:0,    type:null,        applies:"polymorphed", text:"Transform a creature into a beast." },
    { name:"Hold Monster",      level:5, school:"enchantment",  range:90,  duration:10, conc:true,  save:"wis", dmg:0,    type:null,        applies:"paralyzed",   text:"Wis save or paralyzed (any creature type)." },
    { name:"Cone of Cold",      level:5, school:"evocation",    range:0,   duration:0,  conc:false, save:"con", dmg:36,   dice:"8d8",   type:"cold",      applies:null,          area:{shape:"cone",size:60},   text:"60-ft cone, 8d8 cold, Con save for half." },
    { name:"Cloudkill",         level:5, school:"conjuration",  range:120, duration:10, conc:true,  save:"con", dmg:22,   dice:"5d8",   type:"poison",    applies:"poisoned",    area:{shape:"circle",size:20}, text:"20-ft sphere of poison gas, 5d8 Con save half." },
  ],
};

// Standard 5e conditions for quick-apply
const CONDITIONS = ["blinded","charmed","frightened","grappled","incapacitated","invisible",
  "paralyzed","petrified","poisoned","prone","restrained","stunned","unconscious"];

// The 13 damage types (for resistances / immunities / vulnerabilities)
const DAMAGE_TYPES = ["acid","bludgeoning","cold","fire","force","lightning",
  "necrotic","piercing","poison","psychic","radiant","slashing","thunder"];

const ABILITIES = ["str","dex","con","int","wis","cha"];

if (typeof window !== "undefined") {
  window.SRD = SRD; window.CONDITIONS = CONDITIONS;
  window.DAMAGE_TYPES = DAMAGE_TYPES; window.ABILITIES = ABILITIES;
}
