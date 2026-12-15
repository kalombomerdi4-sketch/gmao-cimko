// Seed data — CIMKO cement plant (extracted from uploaded source code)
export const ROLES = [
  { id: "gestionnaire",  level: 0, scope: "global",    label: { fr: "Gestionnaire de Maintenance", en: "Maintenance Manager" } },
  { id: "manager",       level: 1, scope: "dept",      label: { fr: "Manager", en: "Manager" } },
  { id: "deputy",        level: 1, scope: "dept",      label: { fr: "Deputy Manager", en: "Deputy Manager" } },
  { id: "assistant",     level: 2, scope: "dept",      label: { fr: "Assistant Manager", en: "Assistant Manager" } },
  { id: "superviseur",   level: 3, scope: "dept-zone", label: { fr: "Superviseur", en: "Supervisor" } },
  { id: "technicien",    level: 4, scope: "dept-zone", label: { fr: "Technicien", en: "Technician" } },
  { id: "ingenieur",     level: 3, scope: "dept",      transverse: true, label: { fr: "Ingénieur", en: "Engineer" } },
];

export const DEPARTMENTS = {
  electrique: { label: { fr: "Electrique", en: "Electrical" }, color: "#C8801B", soft: "#FBEFDD" },
  mecanique:  { label: { fr: "Mécanique",  en: "Mechanical"  }, color: "#4B5A68", soft: "#EAEDF0" },
};

// Permissions per role (matrix)
export const PERMISSIONS = {
  plan_edit:   { fr: "Créer / modifier le planning", en: "Create / edit planning" },
  plan_sign:   { fr: "Signature finale du planning", en: "Final sign-off on planning" },
  ot_assign:   { fr: "Envoyer un OT au technicien", en: "Issue a work order to technician" },
  ot_urgent:   { fr: "Déclencher un OT urgent", en: "Trigger an urgent work order" },
  ot_execute:  { fr: "Exécuter / clôturer un OT", en: "Execute / close a work order" },
  reports_view:{ fr: "Consulter les rapports", en: "View reports" },
  reports_dept:{ fr: "Vue transversale multi-département", en: "Cross-department view" },
};
export const PERMISSION_MATRIX = {
  gestionnaire: ["plan_edit","plan_sign","ot_assign","ot_urgent","ot_execute","reports_view","reports_dept"],
  manager:      ["plan_edit","plan_sign","reports_view"],
  deputy:       ["plan_edit","reports_view"],
  assistant:    ["ot_urgent","reports_view"],
  superviseur:  ["ot_assign","ot_urgent","reports_view"],
  technicien:   ["ot_execute"],
  ingenieur:    ["ot_urgent","reports_view"],
};

// Pages autorisées par rôle (cohérent avec la hiérarchie)
export const ROLE_MODULES = {
  gestionnaire: ["admin","equip","ot","plan","load","stock","prov","report","hist","dash","reco","map"],
  manager:      ["admin","equip","ot","plan","load","stock","prov","report","hist","dash","reco","map"],
  deputy:       ["admin","equip","ot","plan","load","stock","prov","report","hist","dash","reco","map"],
  assistant:    ["equip","ot","plan","load","report","hist","dash","reco","map"],
  superviseur:  ["equip","ot","plan","stock","hist","map"],
  technicien:   ["ot","hist","map"],
  ingenieur:    ["equip","ot","reco","hist","report","dash"],
};

// 13 comptes de départ (du fichier source)
export const SEED_USERS = [
  { id:"u1",  nom:"Kalonji Mbuyi",     matricule:"EL-0142", email:"k.mbuyi@cimko.cd",  role:"gestionnaire", dept:null,           actif:true, phone:"+243 81 000 0142", password:"demo1234" },
  { id:"u2",  nom:"Tshibangu Kabeya",  matricule:"EL-0089", email:"t.kabeya@cimko.cd", role:"manager",      dept:"electrique",   actif:true, phone:"+243 81 000 0089", password:"demo1234" },
  { id:"u3",  nom:"Mwamba Ilunga",     matricule:"ME-0071", email:"m.ilunga@cimko.cd", role:"manager",      dept:"mecanique",    actif:true, phone:"+243 81 000 0071", password:"demo1234" },
  { id:"u4",  nom:"Nsimba Kanku",      matricule:"EL-0104", email:"n.kanku@cimko.cd",  role:"deputy",       dept:"electrique",   actif:true, phone:"+243 81 000 0104", password:"demo1234" },
  { id:"u5",  nom:"Kayembe Ntumba",    matricule:"ME-0058", email:"k.ntumba@cimko.cd", role:"deputy",       dept:"mecanique",    actif:true, phone:"+243 81 000 0058", password:"demo1234" },
  { id:"u6",  nom:"Mutombo Kalala",    matricule:"EL-0121", email:"m.kalala@cimko.cd", role:"assistant",    dept:"electrique",   actif:true, phone:"+243 81 000 0121", password:"demo1234" },
  { id:"u7",  nom:"Ngoyi Ditend",      matricule:"ME-0092", email:"n.ditend@cimko.cd", role:"assistant",    dept:"mecanique",    actif:false,phone:"+243 81 000 0092", password:"demo1234" },
  { id:"u8",  nom:"Kabongo Muya",      matricule:"EL-0155", email:"k.muya@cimko.cd",   role:"superviseur",  dept:"electrique",   actif:true, phone:"+243 81 000 0155", password:"demo1234", zone:"Instrumentation · Ligne cuisson" },
  { id:"u9",  nom:"Lumbala Cimenga",   matricule:"ME-0110", email:"l.cimenga@cimko.cd",role:"superviseur",  dept:"mecanique",    actif:true, phone:"+243 81 000 0110", password:"demo1234", zone:"Broyeur cru · Convoyeurs" },
  { id:"u10", nom:"Bakajika Ntambwe",  matricule:"EL-0201", email:"b.ntambwe@cimko.cd",role:"technicien",   dept:"electrique",   actif:true, phone:"+243 81 000 0201", password:"demo1234" },
  { id:"u11", nom:"Kasongo Mbayo",     matricule:"EL-0207", email:"k.mbayo@cimko.cd",  role:"technicien",   dept:"electrique",   actif:true, phone:"+243 81 000 0207", password:"demo1234" },
  { id:"u12", nom:"Mukendi Tshite",    matricule:"ME-0188", email:"m.tshite@cimko.cd", role:"technicien",   dept:"mecanique",    actif:true, phone:"+243 81 000 0188", password:"demo1234" },
  { id:"u13", nom:"Ilunga Ditu",       matricule:"EL-0177", email:"i.ditu@cimko.cd",   role:"ingenieur",    dept:"electrique",   actif:true, phone:"+243 81 000 0177", password:"demo1234" },
];

// Équipements réels de la zone 100 (extrait Excel) + zone 200/300/400/500/600/700
function makeEquip(tag, name, subdept, zone, criticality="moyen") {
  return { id: "e" + tag.replace(/\./g,""), tag, name, subdept, zoneId: "z" + zone, criticality };
}

// On génère 200 équipements répartis sur 7 zones, dept electrique (référence au fichier source)
const RAW_EQ = [
  ["111.AF060M01","Apron feeder Motor","electrique","100","moyen"],
  ["111.SX061M01","Spillage conveyor Motor","electrique","100","faible"],
  ["111.BC200M01","Belt conveyor motor","electrique","100","moyen"],
  ["111.SC301M01","Screw Conveyor Motor","electrique","100","faible"],
  ["111.FN303M01","Filter Fan Motor","electrique","100","faible"],
  ["112.RC100M01","Twin Shaft Motor","electrique","100","moyen"],
  ["112.SH201M01","shredder converter feeder Motor","electrique","100","moyen"],
  ["113.BC210M01","Belt conveyor motor","electrique","100","faible"],
  ["114.BC060M01","Belt conveyor motor","electrique","100","faible"],
  ["200.GR010M01","Raw material grinding Motor","electrique","200","critique"],
  ["212.HC100M01","Gypsum hammer crusher Motor","electrique","200","critique"],
  ["211.BC100M01","Belt conveyor motor","electrique","200","faible"],
  ["300.WF150M01","weight feeder Motor","electrique","300","moyen"],
  ["331.CP280M01","compressor motor","electrique","300","faible"],
  ["321.RM050M01","Raw Mill Motor","electrique","300","critique"],
  ["400.EL990M01","Elevator Motor","electrique","400","moyen"],
  ["431.MD140M01","Main Drive Motor","electrique","400","critique"],
  ["441.EP551M01","Electrostatic precipitator Motor","electrique","400","moyen"],
  ["421.KL200M01","Cooler Motor","electrique","400","moyen"],
  ["500.BC500M01","Belt conveyor motor","electrique","500","faible"],
  ["531.MD152M01","Main drive Motor — Broyeur ciment","electrique","500","critique"],
  ["540.PK100M01","Packer Motor","electrique","500","moyen"],
  ["600.BL300M01","blower Motor","electrique","600","faible"],
  ["643.PP13202W101","bag directing belt Motor","electrique","600","moyen"],
  ["700.CP110","compressor motor","electrique","700","moyen"],
  ["762.WP110M01","water pump Motor","electrique","700","moyen"],
  ["800.EG610","Générateur de secours 800","electrique","800","critique"],
];

// Génère des équipements additionnels pour atteindre 200 items
function generateExtraEquipment() {
  const types = [
    ["AF","Apron feeder"],["SX","Spillage conveyor"],["BC","Belt conveyor"],
    ["FN","Filter Fan"],["SH","Shredder"],["RC","Twin Shaft"],["RM","Raw Mill"],
    ["MD","Main Drive"],["EL","Elevator"],["BL","Blower"],["CP","Compressor"],
    ["WP","Water pump"],["PK","Packer"],["EP","Electrostatic precipitator"]
  ];
  const out = [];
  for (const zone of ["100","200","300","400","500","600","700","800"]) {
    for (let i = 0; i < 20; i++) {
      const [code,name] = types[i % types.length];
      const tag = `${zone}.${code}${String(100+i*10).padStart(3,"0")}M01`;
      const criticality = (i % 5 === 0) ? "critique" : (i % 3 === 0 ? "moyen" : "faible");
      out.push([tag, `${name} Motor`, "electrique", zone, criticality]);
    }
  }
  return out;
}
const ALL_EQ = [...RAW_EQ, ...generateExtraEquipment()];

export const SEED_EQUIPMENTS = ALL_EQ.map(([tag,name,sub,zone,crit]) => makeEquip(tag,name,sub,zone,crit));

// Quelques OTs pour démarrer (liés aux équipements ci-dessus)
function d(offset){
  const dt = new Date("2026-10-01");
  dt.setDate(dt.getDate() - offset);
  return dt.toISOString().slice(0,10);
}
export const SEED_OTs = [
  { id:"o1", number:"OT-EL-2026-0031", equipmentTag:"111.AF060M01", equipmentName:"Apron feeder Motor",
    dept:"electrique", zoneCode:"100", type:"preventif", status:"termine", priority:"normale",
    technicianId:"u11", superviseur:"Kabongo Muya",
    description:"Contrôle mensuel vibratoire et thermique.",
    createdOn:d(3), dueDate:d(0),
    tasks:["Mesure vibration palier DE","Mesure thermique stator","Graissage roulements"],
    partsUsed:[{ref:"LUB-EP2", qty:2}],
    rca:{ symptom:"RAS — contrôle programmé", cause:"PM planifiée", remedy:"Contrôles réalisés, valeurs dans la norme" } },

  { id:"o2", number:"OT-EL-2026-0032", equipmentTag:"431.MD140M01", equipmentName:"Main Drive Motor",
    dept:"electrique", zoneCode:"400", type:"correctif", status:"en_cours", priority:"haute",
    technicianId:"u13", superviseur:"Kabongo Muya",
    description:"Vibration excessive palier moteur.",
    createdOn:d(5), dueDate:d(-2),
    tasks:["Vérifier alignement","Reprendre serrage boulonnerie","Mesure vibratoire après intervention"],
    rca:null },

  { id:"o3", number:"OT-EL-2026-0033", equipmentTag:"212.HC100M01", equipmentName:"Gypsum hammer crusher Motor",
    dept:"electrique", zoneCode:"200", type:"correctif", status:"attente_pieces", priority:"critique",
    technicianId:"u10", superviseur:"Lumbala Cimenga",
    description:"Déclenchement disjoncteur au démarrage — suspicion roulement bloqué.",
    createdOn:d(2), dueDate:d(-3),
    tasks:["Diagnostic électrique","Remplacement roulement DE","Test à vide"],
    partsUsed:[{ref:"RLM-22218", qty:1}],
    rca:null },

  { id:"o4", number:"OT-EL-2026-0028", equipmentTag:"611.BL300M01", equipmentName:"blower Motor",
    dept:"electrique", zoneCode:"600", type:"preventif", status:"planifie", priority:"normale",
    technicianId:"u10", superviseur:"Kabongo Muya",
    description:"Graissage trimestriel programmé.",
    createdOn:d(8), dueDate:d(-5),
    tasks:["Graissage roulements","Contrôle alignement"],
    rca:null },

  { id:"o5", number:"OT-EL-2026-0040", equipmentTag:"421.EL990M01", equipmentName:"Elevator Motor",
    dept:"electrique", zoneCode:"400", type:"urgent", status:"cree", priority:"critique",
    technicianId:"u12", superviseur:"Kabongo Muya",
    description:"Arrêt de sécurité de l'ascenseur en charge.",
    createdOn:d(0), dueDate:d(-1),
    tasks:["Diagnostic fin de course","Vérification contacteur"],
    rca:null },

  { id:"o6", number:"OT-EL-2026-0009", equipmentTag:"212.HC100M01", equipmentName:"Gypsum hammer crusher Motor",
    dept:"electrique", zoneCode:"200", type:"correctif", status:"cloture", priority:"haute",
    technicianId:"u11", superviseur:"Lumbala Cimenga",
    description:"Surchauffe du moteur détectée en marche.",
    createdOn:d(9), dueDate:d(5),
    tasks:["Nettoyage ventilateur","Vérification sonde PT100"],
    partsUsed:[{ref:"INS-PT100", qty:1}],
    rca:{ symptom:"Alarme thermique pendant production", cause:"Encrassement filtre ventilation + sonde vieillissante", remedy:"Nettoyage complet + remplacement sonde PT100" } },

  { id:"o7", number:"OT-EL-2026-0007", equipmentTag:"212.HC100M01", equipmentName:"Gypsum hammer crusher Motor",
    dept:"electrique", zoneCode:"200", type:"urgent", status:"cloture", priority:"critique",
    technicianId:"u10", superviseur:"Lumbala Cimenga",
    description:"Arrêt brutal, bruit anormal du concasseur.",
    createdOn:d(16),
    tasks:["Remplacement roulement DE","Contrôle alignement"],
    partsUsed:[{ref:"RLM-22218", qty:1}],
    rca:{ symptom:"Arrêt d'urgence + bruit anormal", cause:"Roulement DE défaillant", remedy:"Remplacement roulement + contrôle alignement" } },
];

// Stock initial
export const SEED_PARTS = [
  { id:"p1",  ref:"RLM-6205",   name:"Roulement à billes 6205-2RS",  category:"roulements",     zone:"100", qty:3,  threshold:8, supplier:"SKF Afrique",        price:42,  leadTime:21 },
  { id:"p2",  ref:"RLM-22218",  name:"Roulement à rouleaux 22218",  category:"roulements",     zone:"400", qty:12, threshold:5, supplier:"SKF Afrique",        price:185, leadTime:30 },
  { id:"p3",  ref:"COU-B120",   name:"Courroie trapézoïdale B-120", category:"courroies",      zone:"300", qty:6,  threshold:6, supplier:"Gates Industrial",   price:28,  leadTime:14 },
  { id:"p4",  ref:"COU-XPB2500",name:"Courroie XPB 2500",            category:"courroies",      zone:"500", qty:2,  threshold:4, supplier:"Gates Industrial",   price:55,  leadTime:14 },
  { id:"p5",  ref:"JNT-V95",    name:"Joint torique V95",            category:"joints",         zone:"200", qty:24, threshold:10,supplier:"Rawji Industrial",   price:4,   leadTime:7  },
  { id:"p6",  ref:"FLT-HYD10",  name:"Filtre hydraulique 10µ",       category:"filtres",        zone:"600", qty:5,  threshold:6, supplier:"Rawji Industrial",   price:33,  leadTime:21 },
  { id:"p7",  ref:"ELE-CTC40A", name:"Contacteur 40A tripolaire",    category:"electrique",     zone:"700", qty:9,  threshold:4, supplier:"Schneider Electric", price:78,  leadTime:45 },
  { id:"p8",  ref:"ELE-FUS32A", name:"Fusible 32A gG",               category:"electrique",     zone:"100", qty:40, threshold:20,supplier:"Schneider Electric", price:6,   leadTime:30 },
  { id:"p9",  ref:"INS-PT100",  name:"Sonde température PT100",     category:"instrumentation",zone:"400", qty:3,  threshold:5, supplier:"Siemens",            price:95,  leadTime:60 },
  { id:"p10", ref:"LUB-EP2",    name:"Graisse EP2 (fût 18kg)",       category:"lubrifiants",    zone:"100", qty:14, threshold:5, supplier:"Total Lubrifiants",  price:120, leadTime:21 },
  { id:"p11", ref:"MEC-CHAINE50",name:"Chaîne à rouleaux 50-1",       category:"mecanique",      zone:"600", qty:8,  threshold:3, supplier:"Rawji Industrial",   price:65,  leadTime:30 },
  { id:"p12", ref:"VIS-M16x60", name:"Boulon M16x60 classe 8.8",     category:"visserie",       zone:"500", qty:150,threshold:50,supplier:"Rawji Industrial",   price:1.2, leadTime:14 },
];

export const SEED_PROVIDERS = [
  { id:"p1", name:"Kongo Elec Services",      specialty:"electrique",     phone:"+243 81 234 5678", email:"contact@kongoelec.cd",   contractStart:"2026-01-01", contractEnd:"2026-12-31", contractStatus:"actif",   contractAmount:"18 500 USD", rating:4, documents:["Certification ISO 9001","Attestation RC"], linkedOts:["OT-EL-2026-0032"] },
  { id:"p2", name:"Schindler RDC",            specialty:"levage",         phone:"+243 82 345 6789", email:"service@schindler-rdc.cd",contractStart:"2025-06-01", contractEnd:"2026-05-31", contractStatus:"actif",   contractAmount:"9 200 USD",  rating:5, documents:["Certification levage","Contrat annuel"],          linkedOts:[] },
  { id:"p3", name:"Générateurs Kinshasa SARL",specialty:"generateurs",    phone:"+243 89 456 7890", email:"info@genkin.cd",         contractStart:"2024-09-01", contractEnd:"2025-08-31", contractStatus:"expire",  contractAmount:"12 000 USD", rating:3, documents:["Fiche technique GE"],                                linkedOts:[] },
  { id:"p4", name:"Instru-Tech Congo",        specialty:"instrumentation",phone:"+243 84 567 8901", email:"contact@instrutech.cd", contractStart:"2026-02-15", contractEnd:"2027-02-14", contractStatus:"actif",   contractAmount:"7 800 USD",  rating:4, documents:[],                                                linkedOts:["OT-EL-2026-0033"] },
  { id:"p5", name:"BTP Songololo",            specialty:"genie_civil",    phone:"+243 85 678 9012", email:"direction@btpsongo.cd", contractStart:"2025-11-01", contractEnd:"2026-01-31", contractStatus:"suspendu",contractAmount:"25 000 USD", rating:2, documents:["Agrément travaux publics"],                         linkedOts:[] },
];
