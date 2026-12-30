// How the computer's voice has to see a word so that it says it right: it reads letters and knows no sounds,
// and says one in five medical words wrong as they are written ("metastasis" as "meta-stay-sis"). Every
// spelling here was found by letting the voice say many and holding the sound against the word's
// pronunciation in a dictionary, was right in four places of a sentence with both voices, or in three of them
// and the word as it is written in fewer, and was read through by eye; the page and the marking keep the
// page's own word. one word a line: the word, a space, what the voice gets. A part after a space is said as a
// word of its own
const LIST = `
achalasia akalayzheea
achilles uhkileez
aching aking
addison addesen
adenine addenin
adenylate adennilate
adenosine uhdennosine
allosteric allestirrik
amniotic amneeahtihk
amyloid ammyloyd
analgesics annalgeziks
antidepressant anteedeepressant
antimicrobial anteamicrobial
aplasia aplayzheea
aplastic ayplasstek
arcuate orkyooat
areola erreeola
arterioles ortirreeoalz
astrocytes asstroasytz
atenolol atennolal
atorvastatin atawrvastattin
autoimmune awtoemyoon
axial acxiuhl
bacilli bacilleye
barre beray
barré beray
basophils baysofihlz
bilaterally by latter uhlee
branchial brangkeaul
bronchi bronkeye
calcitriol calcitryol
capillaries cappalehreez
capillary kappilehree
carotid karotted
carpi korpigh
cefotaxime seffatakseam
chloramphenicol clawramphenicawl
chloroquine klorrokween
choline cholean
cholinergic kolanerjic
choroid cawroid
cimetidine symettidin
ciprofloxacin ciprohfloxasin
concomitant kahnkommihtunt
confluent konfluant
corticosteroid kawrtikosterroyd
covalent cohvaylent
cricoid crycoyd
cyclosporine cykloasporen
cysteine sessteen
cytochrome sightekroam
dengue denggea
digitalis digitallis
diuretic diyooretic
duchenne dewshen
endogenous endajehnous
erythematosus erytheematosus
erythematous errythemmatous
familial famihlial
fascial fasheal
febrile febbryl
follicular folliculer
forearm forrahrm
gaucher goshay
genitalia jenetaylya
glial gliul
gluconeogenesis glookoneeohjennesess
gonococcal gonnococcal
guaiac gwyac
hematemesis heamatemmusis
hilar hylur
histidine hisstedeen
histiocytes hissteaasightz
homonymous homonumous
hydrocele hydresseel
icteric ikterric
ileal illial
ileum illiam
iliac elliak
imatinib emattihneb
impotence empuhtents
insomnia insomneea
interstitium inturstisheeam
intranasal intranayzul
ischemic isskeemik
ischial isskeel
islet ilet
isoflurane isoflurayn
labia laybeaa
labial laybeeal
lamellar lameller
laparotomy lapparattohmy
laryngeal laringeal
levator laveitor
levonorgestrel leevonorgestrel
litre leeter
lobular lobbulur
lysine lighseen
mannitol mannitahl
markedly morkadlea
meatus meaeitus
mediastinal mediastynal
mesenchymal mezenkimal
mesentery messenterri
mesothelioma messotheleaoma
metabolite mehtabbolyt
metabolites matabbuhlights
methylphenidate methalfehniddayt
microcephaly mykrossephalee
microscopy meyecrosskopy
misoprostol mysohprosstol
mitral mightrul
molecule mollecule
mononuclear monnanookleer
musculoskeletal muskyewloskelletel
myometrium myohmeetreeam
neuroendocrine nooroendohcrin
nitric nytrik
occipital ocsippital
opaque opayk
optochin optokin
oropharyngeal orofurynjial
oropharynx orroferrinks
oxalate oxalayt
pancreas pancriass
papillae pepilli
papule papyool
paranasal perrenazel
parotid puhrattihd
patellar peteller
penile peanyl
perianal perreeaynal
perinatal perranaytal
pertussis per tussiss
petechiae peteeki
petechial petekeaal
phenobarbital feenobarbital
phenylalanine fenilallenen
phenylephrine phehnalephran
phenytoin fehnetoin
pheochromocytomas pheochkromocytomas
placental plasentuhl
proline proaline
proteases proteasiz
psoas ssoaas
ptosis tosis
purine pyooreen
purkinje purkinjee
ranitidine ranittadeen
reagin reeayjan
rhonchi rhonkeye
ribosomes rybasomz
secretin sekreatin
semen seemen
sequelae sekwelli
somatostatin somattostaten
somnolent somnoluhnt
spina spighna
splanchnic ssplangknic
streptococci streptukokseye
striae stryee
succinylcholine sukssanylcholeen
symphysis simpfesis
syncope ssinkepe
talus taylus
technetium tehkneeshiam
thenar theenar
theophylline theoffilen
threonine threeneen
thymic thymek
trabecular trebekyewler
trachea traykeea
tracheal treikeeal
tracheostomy treikeeostomy
trachoma trakoma
trichophyton tricoffeton
troponin tropponan
ulnar uhlner
urease yureeays
vancomycin vanco mycin
ventricular ventrihkcular
venules vehnyewls
vesicles vezekalz
vesicular vessikyaler
vitiligo vytalygo
wegener weggenur
xanthine xantheen
`;
// Latin and Greek words written -es and said -eez (menses, meninges, cortices, thromboses): the voice says
// nearly all of them like "lenses". Their ending is spelled out for it the way everyday words write it
// (agencies, policies, energies): "-eez" sounds right too, but pulls the stress to the end. By its kind where
// the ending shows it, so that also a word nobody has tried is right, and one by one where it does not. The
// ordinary words that end alike (doses, services, changes, slides) keep theirs
const EEZ = [
  [
    /(?<=^(?!(?:over|under|mega|primr|[a-z]*(?:cl|p|o)|gluc|fruct|lact|malt|sucr|dextr|cellul)oses|(?:over|under|mega)doses)[a-z]{3,})oses$/,
    'ohcies'
  ],
  [/(?<=[a-z]st)ases$/, 'issies'],
  [/(?<=^(?:ind|(?:neo)?cort|matr|vert|append|ap|var|forn|hel|vort|cod))ices$/, 'icies'],
  [/(?<=(?:menin|phalan|laryn|pharyn|salpin))ges$/, 'gies'], [/(?<=[a-z]{2})itides$/, 'ittidies'],
  [/(?<=[a-z]{3})oides$/, 'oydeez'], [/(?<=[a-z]{3}my)ces$/, 'ceez'], [/(?<=cent)eses$/, 'eecies']
];
const OWN = Object.fromEntries(
    'menses mencies,herpes herpies,feces feecies,faeces feecies,teres teeries,stapes staypies,testes testies,tabes taybies,pubes pubies,facies fayshies,ascites uhsighties,crises crycies,calyces calycies,cervices cervisees,radices raydicies,matrices maytricies,anastomoses uhnastomohcies,phyllodes philohdies,comedones commidohnies,lentigines lentijjinies,impetigines impetidjinies,pyogenes pyahjeneez,monocytogenes monocytahjeneez,fomites foamities,acnes acnies,talipes tallipies,fauces fawcies,ixodes icksohdies,sarcoptes sarcopties,irides irridies,epididymides epididdymideez,coccidioides cocksiddyoydeez,strongyloides stronjiloydeez,entheses enthicies,epiphyses epifficies,meninges mininjies'
        .split(',')
        .map(x => x.split(' ')));
const eez = l =>
    l.endsWith('es') && (OWN[l] || EEZ.reduce((a, [r, to]) => a || r.test(l) && l.replace(r, to), '')) || '';
let all;
const list = () => all ||= new Map(LIST.trim().split('\n').filter(Boolean).map(l => {
  const i = l.indexOf(' ');
  return [l.slice(0, i), l.slice(i + 1).replace(/ /g, '\u00a0')];
}));  // a hard space inside: one word of the page stays one word to be marked (mac.js gives the voice an
      // ordinary one)
const one = w => {
  const m = list();
  const l = w.toLowerCase();
  const s =
      m.get(l) || eez(l) || (/[^s]s$/.test(l) && m.get(l.slice(0, -1)) ? m.get(l.slice(0, -1)) + 's' : '');
  return s && (/^\p{Lu}/u.test(w) ? s[0].toUpperCase() + s.slice(1) : s);
};
export const spelled = t => t.replace(/(?<![\p{L}\p{N}'’])\p{L}{4,}(?![\p{L}\p{N}])/gu, w => one(w) || w);
export const said = w => one(w) || w, size = () => list().size;
