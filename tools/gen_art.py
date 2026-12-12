# イラスト一括生成（Qwen-Image ローカル）。既にあるものはスキップ。
# 使い方: C:\Users\hamuh\ComfyUI\.venv\Scripts\python.exe tools/gen_art.py [name ...]
import json, subprocess, sys, pathlib, shutil

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / 'assets' / 'raw'
RAW.mkdir(parents=True, exist_ok=True)
PY = r'C:\Users\hamuh\ComfyUI\.venv\Scripts\python.exe'
SCRIPT = r'C:\Users\hamuh\.claude\skills\qwen-image\scripts\qwen_image.py'

STYLE = ('Fantasy storybook game card illustration, painterly digital painting with clean shapes and strong silhouette, '
         'warm torchlight against deep teal and purple cave shadows, slightly whimsical and adventurous, high detail, '
         'no text, no letters, no numbers, no frame, no border, no watermark.')
CUT = ('A single isolated object centered in the frame with generous margin, on a perfectly plain flat pure white background, '
       'no shadow on the background, no ground. ')

SPECS = []
def add(name, prompt, aspect='1:1', w=None, h=None):
    SPECS.append((name, prompt, aspect, w, h))

CARDS = {
    # 最初のデッキ
    'shinobi': 'a hooded young thief tiptoeing silently along a dark stone corridor, finger on lips',
    'nukiashi': 'close-up of soft leather boots stepping lightly over a sleeping rat on cave stones',
    'gachan': 'a clumsy thief tripping and dropping a pile of metal pots and pans with a loud crash, startled expression',
    'tanto': 'an old worn short dagger with a wrapped leather hilt lying on a mossy stone',
    # 常設
    'yojinbo': 'a burly bodyguard mercenary with a big axe and a scar, grinning confidently, torchlight',
    'chizu': 'an old parchment map with secret passages unrolled on a wooden table, a candle and compass',
    'tehodoki': 'an old master thief teaching a young apprentice to pick a lock by candlelight, lockpicks laid out on a cloth',
    'seiten': 'an ornate golden holy book glowing with light on a stone pedestal',
    'komori': 'a swarm of small purple bats with glowing eyes flying out of a dark cave',
    # 山札
    'mihari': 'two sleepy dungeon guards changing shifts at a torch-lit gate, one yawning, a thief sneaking past behind',
    'nageknife': 'three throwing knives flying through the air leaving silver streaks in a dark cave',
    'kemuri': 'a smoke bomb bursting into thick grey-purple smoke, a thief vanishing inside it',
    'uwasa': 'a small hidden tunnel opening behind a loose brick wall, faint light beyond',
    'suzu': 'a fine cloak with many tiny golden bells sewn on, hanging on a hook',
    'tebukuro': 'a pair of black thief gloves holding sparkling gold coins',
    'tate': 'a round shield made of shimmering red dragon scales',
    'nioi': 'a curious thief sniffing the air as golden sparkles of treasure drift from a dark passage',
    'kagewatari': 'a thief stepping into a shadow on the wall and emerging from another shadow, magical dark wisps',
    'nanatsu': 'a thief tool roll laid open with lockpicks, rope, hook, small saw, chalk and lantern',
    'sokonuke': 'a small but brave halfling warrior shouting and charging with a sword raised high',
    'yomigaeri': 'a thief tossing an old useless trinket into a deep dark chasm with determination',
    'shinkai': 'ghostly blue whispers swirling up from a bottomless chasm deep underground',
    'kusari': 'a kusarigama sickle and chain weapon spinning in motion',
    'oneten': 'a thief diving into a huge overflowing pile of gold coins with joy',
    'hayagake': 'a pair of magical winged running boots with motion lines',
    'shinmai': 'a careful thief testing the floor with a long pole before stepping, pressure plate trap visible',
    'ookami': 'a signal fire with tall column of smoke rising up through a cave chimney',
    'kagi': 'a large iron ring full of many old keys of different shapes',
    'chizushi': 'a boastful mapmaker with a big feathered hat pointing at a huge map, exaggerating',
    'kaji': 'a young blacksmith apprentice hammering a glowing sword on an anvil, sparks flying',
    'ginyu': 'a cheerful bard playing a lute and singing in a cave, music notes glowing',
    'neko': 'a sly black cat carrying a gold coin in its mouth, sneaking',
    'kishi': 'a down-on-his-luck knight in dented armor with a chipped greatsword, determined face',
    'yakushi': 'a kind traveling herbalist with a basket of glowing herbs and potion bottles',
    'kogyoku': 'a large brilliant cut red ruby glowing on dark velvet',
    'suigyoku': 'a large brilliant emerald glowing green on dark velvet',
    'hoshi': 'a fallen star fragment, a radiant crystal shard emitting starlight',
    'kohaku': 'a polished amber stone with a tiny ancient insect inside, warm glow',
    'nezumi': 'a big fat cave rat with red eyes and sharp teeth, menacing but slightly comical',
    'hone': 'a skeleton sentry with a rusty spear and shield guarding a door',
    'kumo': 'a giant venomous purple spider with glowing green fangs on its web',
    'ogre': 'a huge ogre cook with an apron and a giant cleaver stirring a cauldron',
    'tokage': 'a basilisk lizard with glowing petrifying eyes, stone statues behind it',
    'mimic': 'a treasure chest mimic monster with sharp teeth and a long tongue',
    'yurei': 'a lost pale blue ghost floating sadly with a little lantern',
    'goblin': 'a gang of three mischievous goblin thieves with sacks and daggers',
    'saidan': 'a forgotten mossy stone altar glowing with soft healing green light',
    'kakushi': 'a secret revolving bookshelf door half open in a stone wall',
    'lever': 'a big rusty lever next to a rope bridge over a chasm',
    'tsubo': 'an ornate greedy-looking ceramic pot overflowing with coins, with a grinning face painted on it',
    'shrine': 'a small stone shrine with paper charms that wards off dragons, calm blue glow',
    # 追加分（山札100枚化）
    'suishowatari': 'a nimble thief running across a bridge of glowing blue crystals over a chasm, crystals cracking noisily',
    'tegata': 'a wax-sealed thieves guild pass on parchment with a dagger-and-key emblem, cards being shuffled beside it',
    'tsugeguchi': 'a sneaky goblin whispering into the ear of a giant sleeping dragon, pointing at a distant thief',
    'mekiki': 'an old jeweler examining a sparkling gem through a brass loupe, gems on a velvet cloth',
    'mouja': 'a greedy dwarf hugging a pile of gold coins with glowing hungry eyes',
    'atoshimatsu': 'a thief quietly sweeping up broken pots and pans into a sack, cleaning up after a mess',
    'hirakinaori': 'a cocky thief marching loudly and banging a pan like a drum, grinning boldly',
    'nusumigiki': 'a thief pressing a long brass listening tube against a stone wall to hear secrets in the next room',
    'kagenui': 'a ninja-like thief walking on shadows past sleeping monsters in a tunnel',
    'irekawari': 'a magician thief swapping one glowing card for another with sleight of hand',
    'shahon': 'a scribe quill pen writing glowing golden letters into a holy book by candlelight',
    'totsugeki': 'a reckless warrior charging forward with a spear, bleeding but determined',
    'annai': 'a friendly cave guide with a lantern and a walking stick pointing down a tunnel',
    'taicho': 'a stern mercenary captain in battered armor raising a sword to rally troops',
    'shushu': 'an eccentric old man with a magnifying glass surrounded by shelves of colorful gems',
    'getcho': 'a milky moonstone gem glowing with soft pale blue light, chiming loudly',
    'kokuyo': 'a large jagged black obsidian gem pulsing with purple light deep in an abyss',
    'worm': 'a giant rock-eating worm bursting out of a cave wall with stone teeth',
    'mukade': 'a giant centipede made of translucent crystal crawling over crystal clusters',
    'gargoyle': 'a stone gargoyle perched on a ledge with glowing red eyes, watching and shrieking',
    'hyena': 'a mangy cave hyena laughing and howling loudly, glowing eyes',
    'torokko': 'an old rusty mine cart on rails rattling down a tunnel',
    # 見本拡張
    'korinoya': 'an arrow made of blue ice flying and leaving frost crystals',
    'yukiotoko': 'a cute but grumpy baby yeti with white fur throwing a snowball',
    'hyoketsu': 'an hourglass filled with frozen blue sand covered in frost',
    'shirokitsune': 'a white fox spirit with glowing blue eyes guiding the way through an icy cave',
    # 拡張「亡者の地下墓地」
    'kinsho': 'a forbidden ancient book with a chained cover and glowing purple runes, copied pages scattered in a crypt library',
    'kantera': 'an old iron lantern held up by a gravekeeper in a dark catacomb corridor lined with skulls, warm light pushing back the darkness',
    'harigane': 'nimble fingers twisting thin wires into lockpicks in front of an old iron padlock',
    'kagishi': 'a young locksmith apprentice with a ring of many keys and a leather tool roll, cheeky grin',
    'chinkon': 'a small silver bell ringing softly with calming blue light, faint ghost wisps fading away',
    'junrei': 'a pilgrim walking staff with a small hanging lantern, resting against a mossy stone shrine',
    'bochizu': 'an old map of underground catacombs drawn on yellowed parchment with skull marks and passages',
    'honefue': 'a flute carved from bone being played, eerie green notes echoing in a crypt',
    'shishakin': 'old tarnished gold coins placed on the eyes of a stone tomb effigy, a thief reaching for them',
    'kannofuta': 'a heavy wooden coffin lid used as a shield by a thief, stone crypt background',
    'tsuruhashi': 'a grave robber pickaxe striking stone, sparks and dust in a dark tomb',
    'haraishi': 'an exorcist in white robes holding a paper charm and a sword, banishing a ghost',
    'annaineko': 'a black cat with glowing yellow eyes leading the way through a catacomb with a tiny lantern on its collar',
    'shajiso': 'a hooded scribe monk copying a book by candlelight in an underground library',
    'sasayaki': 'translucent ghost faces whispering into the ear of a nervous thief in the dark',
    'yome': 'close-up of a thief eyes glowing faintly as they see through pitch darkness of a tomb corridor',
    'nukemichi': 'a thief digging a narrow tunnel through earth and bones with a small shovel',
    'shokudai': 'a tall ornate candelabra with many candles lighting a vaulted mausoleum hall',
    'kumotsu': 'a stone offering plate with bread, fruit and a few coins before a small grave altar',
    'seisui': 'a glass vial of holy water glowing with soft white light, droplets in the air',
    'shiryo': 'a sinister necromancy grimoire bound in dark leather with a skull clasp, green smoke rising',
    'techo': 'a worn leather notebook of a grave robber with sketches of tombs and lock mechanisms, a pencil',
    'shoro': 'a hunchbacked bell tower keeper pulling a huge bell rope, sound waves rippling',
    'torokami': 'a gentle old shrine keeper lighting stone lanterns along an underground path',
    'sabiyari': 'a rusty old spear with a broken shaft wrapped in cloth, leaning on a tomb wall',
    'kubinashi': 'a headless knight in black armor raising a great sword, ghostly blue flames at the neck',
    'maisonin': 'a burly undertaker with a shovel and a lantern standing beside freshly dug graves',
    'kosen': 'a heap of ancient tarnished coins spilling from a broken burial urn',
    'kaidan': 'a hidden spiral staircase revealed behind a sliding stone wall, leading down into darkness',
    'mayoke': 'paper talisman charms with red ink seals fluttering on a string in a crypt doorway',
    'hakamori': 'a kindly old gravekeeper with a lantern and a bunch of keys, white beard',
    'gakushi': 'a funeral procession musician playing a mournful violin, candles and veiled mourners behind',
    'nukegara': 'an empty translucent cloak floating in the air as if worn by an invisible ghost',
    'kuroshinju': 'a large black pearl glowing with an eerie inner light, resting in an open dark shell',
    'honeyubiwa': 'a ring carved from bone with a small red gem, on a velvet cloth',
    'konseki': 'a pale blue soul gem with a tiny ghost swirling inside it',
    'kongoseki': 'a huge dark diamond from the underworld radiating purple and black light',
    'namidaishi': 'a teardrop shaped clear crystal shedding glowing droplets of light',
    'gaikotsu': 'a wandering skeleton with a rusty sword and a lantern shambling through a catacomb',
    'karasu': 'a black carrion crow with red eyes perched on a skull, cawing',
    'jibakurei': 'a bound ghost chained to a tomb, wailing, pale green spectral form',
    'banken': 'a fierce black guard dog with glowing eyes and a spiked collar guarding a cemetery gate',
    'shikabane': 'a shambling zombie in tattered burial clothes reaching forward, cartoonish rather than gory',
    'honekishi': 'a skeleton knight in rusted armor with a shield and a key hanging from its belt',
    'kyuketsu': 'a vampire bat with spread wings and fangs swooping down',
    'shugozo': 'a giant stone guardian statue of a mausoleum coming to life with glowing eyes',
    'daija': 'a huge pale serpent coiled in an open grave pit, hissing',
    'mojya': 'a crowd of translucent wandering ghosts moaning in a misty corridor',
    'kagirei': 'a small ghost clutching a large old key protectively, glowing softly',
    'bohi': 'a forgotten mossy gravestone with faded engravings glowing faintly',
    'kakushibako': 'a small hidden wooden box opened to reveal a bundle of lockpicks and keys',
    'seisen': 'a sacred underground spring with glowing turquoise water in a stone basin',
    'kuzure': 'a crumbling stone staircase collapsing into a pit, dust and falling rocks',
    'kane': 'a huge bronze funeral bell hanging in an underground chapel, ringing with golden waves',
    # 拡張「剣と牙の坑道」
    'keiko': 'a young thief practicing silent footwork and quick hands in a torch-lit training room, chalk marks on the floor',
    'iwaoni': 'a huge horned rock-eating ogre with stony skin chewing a boulder in a deep dark cave, glowing eyes',
    'togi': 'a whetstone sharpening a gleaming blade with sparks in a dark workshop',
    'tekko': 'a pair of riveted iron gauntlets clenched into fists',
    'soken': 'twin curved swords crossed, gleaming in torchlight',
    'nageono': 'a throwing axe spinning through the air in a dark cave tunnel',
    'katabira': 'a chainmail shirt hanging on a wooden stand, glinting',
    'kenbu': 'a graceful swordsman performing a sword dance with flowing cloak, blades leaving light trails',
    'taiko': 'a large war drum with leather straps being beaten, shockwaves in the air',
    'ro': 'a blazing blacksmith forge with glowing orange coals and swords being heated',
    'ikki': 'a lone warrior charging into a horde of shadowy monsters, sword raised high',
    'ryugoroshi': 'a gigantic dragon-slaying greatsword glowing red, stuck in a stone, dragon bones around',
    'kyosen': 'a vial of glowing red berserker potion with steam, a snarling face reflected in it',
    'gunshi': 'an old strategist book of tactics open with maps and battle diagrams, a quill',
    'utage': 'a lavish feast table overflowing with roast meat and wine, adventurers cheering',
    'iwaizake': 'two adventurers clinking big mugs of celebratory ale, foam splashing',
    'kenjutsu': 'an illustrated swordsmanship manual open showing sword stances',
    'hanomichi': 'a narrow secret passage lined with old embedded blades, a thief slipping through',
    'kakushizaya': 'a hidden sheath concealed inside a boot with a small dagger',
    'tsuchi': 'a massive bone-crushing war hammer with iron spikes',
    'senri': 'a leather loot bag overflowing with coins and trinkets taken from monsters',
    'tanso': 'a short scout spear with a feather tassel leaning on a rock',
    'ketto': 'two duelists bowing to each other before a duel, swords drawn',
    'hoko': 'a group of warriors shouting a battle cry with raised weapons',
    'kesshi': 'a desperate warrior charging recklessly, bleeding but fierce',
    'maken': 'a cursed demonic sword with purple flames and an eye on the hilt',
    'takibi': 'a small campfire in a cave with adventurers resting, a pot over the fire',
    'teitetsu': 'a horseshoe glowing with wind magic, motion lines',
    'kenshi': 'a wandering swordsman mercenary with a straw hat and a long blade',
    'oyakata': 'a burly master blacksmith with a big hammer and leather apron, proud grin',
    'sakaba': 'a tavern bouncer with crossed arms and a club, standing by a door',
    'gakudan': 'a traveling band of musicians with lute, flute and drum playing cheerfully',
    'tatemochi': 'a young squire carrying a big round shield, loyal and nervous',
    'kentoshi': 'a muscular arena gladiator with a helmet, trident and net',
    'sekko': 'an old veteran scout with a hooded cloak and a spyglass',
    'dancho': 'a scarred mercenary captain with a cape, pointing forward commanding troops',
    'minarai': 'a young apprentice knight in oversized armor holding a wooden sword',
    'chikogyoku': 'a blood red ruby gem glowing with a sinister light',
    'tsukaishi': 'a sword hilt decorated with a large sapphire gem',
    'kinhai': 'a golden champion cup trophy filled with coins',
    'kubikazari': 'a necklace of shimmering dragon scales with a gem pendant',
    'kurogane': 'a black iron crown with dark gems on a stone altar',
    'tessho': 'a raw iron crystal ore glittering in a rock',
    'nezumigun': 'a swarm of mine rats with glowing red eyes running over pickaxes',
    'ari': 'giant iron-eating ants chewing a metal mine cart',
    'kibaokami': 'a fanged grey wolf snarling in a cave, drooling',
    'kenrei': 'a ghostly swordsman specter holding a translucent sword',
    'yoroi': 'an empty suit of animated armor guarding a doorway with a halberd',
    'soto': 'a two-headed giant serpent coiled in a deep cave',
    'kyojin': 'a towering mine giant carrying a huge pickaxe, crouching in a tunnel',
    'hitokage': 'a fire-breathing lizard spitting flames on cave rocks',
    'kenkurai': 'a rust monster creature devouring a sword, metal shards flying',
    'tozokugari': 'a grim thief hunter with a crossbow and wanted posters',
    'kuma': 'a huge cave bear roaring on its hind legs',
    'hosekikui': 'a crystal-covered beast eating gemstones in a deep cavern',
    'bukidana': 'a wooden weapon rack full of swords, axes and spears',
    'toshokane': 'a large bronze arena bell hanging from a stone arch',
    'toishiguruma': 'an old grinding wheel whetstone with a crank and sparks',
    'kassha': 'a mine shaft pulley with rope and a hanging bucket',
    'taru': 'a wooden barrel of green healing salve with bandages around',
    # 拡張「歴戦の冒険者」
    'kohei': 'a scarred grizzled old veteran soldier with eyepatch and battered armor, tough smile',
    'saifu': 'a cursed leather purse oozing dark purple smoke, coins with skull marks spilling out',
    'seiyaku': 'a blood oath ritual, a dagger cutting a palm over an old parchment contract, candles',
    'kabuto': 'a heavy horned warrior helmet of a legendary hero, dented and battle-worn',
    'kan': 'a veteran adventurer with closed eyes sensing danger, glowing aura, time slowing with floating sand',
    'neri': 'adventurers rearranging cards and maps on a table, planning a new strategy by lantern light',
    'aibo': 'an old loyal veteran companion adventurer with a grey beard and a backpack, giving a thumbs up',
    'kanteishi': 'a treasure appraiser with a monocle examining a glowing gemstone with tweezers',
    'kinen': 'an ornate commemorative dagger in a velvet display case with engraved inscription',
    'hata': 'a tattered banner of fame with a heroic emblem waving on a pole in the wind',
    'daitozoku': 'a retired master thief, elderly but sly, sitting on a pile of loot with a pipe',
    'nagagutsu': 'a pair of well-worn comfortable leather boots, patched and broken in',
    'furutoishi': 'an old cracked whetstone worn into a curve from years of use, with a knife',
    'urami': 'a vengeful wailing ghost with long hair and chains, cold blue mist',
    'boreikishi': 'a phantom knight in spectral armor riding through a dark crypt, ghostly blue flames',
}
for k, d in CARDS.items():
    add('c_' + k, d.capitalize() + '. ' + STYLE)

TOK = {
    't_potion': 'a small round glass potion bottle with glowing red liquid and a cork',
    't_potion2': 'a large ornate glass potion flask with glowing red liquid',
    't_coin2': 'a small leather pouch with a few gold coins spilling out',
    't_coin5': 'a clay pot full of gold coins',
    't_egg': 'a speckled dragon egg, dark green with golden spots',
    't_hush': 'a small paper packet of sparkling silver powder',
    't_focus': 'a stick of incense with purple swirling smoke',
    't_focus2': 'an ornate golden incense burner with glowing blue smoke',
    't_kotsu': 'a small rolled paper scroll tied with a red string, with a black ninja mask emblem',
    't_toishi': 'a grey whetstone with a small sharp knife resting on it, sparks',
    't_boots': 'a single bright turquoise and green feather with swirling green wind magic around it',
    't_chalice': 'a silver chalice with a crescent moon emblem, glowing softly',
    't_key': 'an ornate golden skeleton key',
    't_bag': 'a big leather adventurer backpack with straps',
    't_crown': 'a golden crown with dragon motifs and red gems',
    't_pr_scout': 'a rescued scout prisoner with broken shackles, holding a map, small portrait icon',
    't_pr_monk': 'a rescued monk prisoner with broken shackles praying with a glowing hand',
    't_pr_merchant': 'a rescued merchant prisoner with broken shackles holding a coin purse',
    't_pr_noble': 'a rescued noble prisoner with broken shackles wearing a fancy ruffled collar and a small crown',
    't_pr_adventurer': 'a rescued adventurer prisoner with broken shackles holding a dragon egg',
    't_pr_locksmith': 'a rescued locksmith prisoner with broken shackles holding lockpicks',
    't_idol': 'a small golden frog idol statue with emerald eyes',
    't_medal': 'a gold medal of a sword master with crossed swords engraved, on a red ribbon',
    't_pick': 'a pair of thin steel lockpicks crossed',
    'art_5': 'a small golden idol statue of a cat',
    'art_10': 'an ancient jeweled dagger in a golden sheath',
    'art_15': 'a crystal skull with glowing blue eyes',
    'art_20': 'a golden harp with gemstones',
    'art_25': 'a royal scepter with a large glowing orb',
    'art_30': 'a magnificent dragon heart gem, huge glowing red crystal in gold setting',
    'art_40': 'an ancient golden dragon statue coiled around a huge blazing violet orb, with black obsidian base',
    'p0': 'a cute chibi thief figure board game pawn painted red, hooded, standing',
    'p1': 'a cute chibi thief figure board game pawn painted blue, hooded, standing',
    'p2': 'a cute chibi thief figure board game pawn painted green, hooded, standing',
    'p3': 'a cute chibi thief figure board game pawn painted yellow, hooded, standing',
    'dragon': 'a huge fearsome red dragon flying with wings spread and mouth open breathing, full body side view',
}
for k, d in TOK.items():
    add(k, CUT + d + '. Fantasy game icon, painterly, clean silhouette, no text, no letters.')

add('title', 'Wide key visual for a fantasy deck-building board game: a group of four small hooded thieves sneaking through a vast cave '
    'full of glittering treasure piles and ancient artifacts, a giant red dragon sleeping curled on a mountain of gold in the background, '
    'one eye slightly open, torchlight and crystal glow, dramatic and fun. ' + STYLE, '16:9')
add('board', 'Top-down view of a huge underground dungeon cave system seen from above like an old adventure map: rough dark stone, '
    'glowing crystal clusters, underground streams, scattered bones and coins, deeper areas toward the bottom becoming darker red with lava glow, '
    'the top edge shows grass and daylight of the surface. Low contrast and soft so game pieces can be placed on top, no rooms drawn, no paths, '
    'no text. Painterly fantasy map texture.', None, 800, 1120)


def run(name, prompt, aspect, w, h):
    out = RAW / f'{name}.png'
    if out.exists():
        return
    pf = RAW / f'_{name}.txt'
    pf.write_text(prompt, encoding='utf-8')
    args = [PY, SCRIPT, '--prompt-file', str(pf), '--out', str(RAW / '_tmp'), '--name', name]
    if w: args += ['--width', str(w), '--height', str(h)]
    else: args += ['--aspect', aspect]
    r = subprocess.run(args, capture_output=True, text=True, encoding='utf-8')
    pf.unlink(missing_ok=True)
    try:
        j = json.loads(r.stdout.strip().splitlines()[-1])
    except Exception:
        print('FAIL', name, r.stdout[-300:], r.stderr[-300:], flush=True); return
    if not j.get('ok'):
        print('FAIL', name, j, flush=True); return
    shutil.move(j['images'][0]['path'], out)
    print('ok', name, j['images'][0].get('seconds'), flush=True)


if __name__ == '__main__':
    only = set(sys.argv[1:])
    for n, p, a, w, h in SPECS:
        if only and n not in only: continue
        run(n, p, a, w, h)
    print('done', flush=True)
