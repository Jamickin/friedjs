// The sample shelf: three public-domain books (from Standard Ebooks' sources,
// built into EPUBs without their pictures) and, for each, a handful of
// entries written ahead of time. These stand in for entries an AI would
// write: each note has the place from which it may be shown ("first": where
// the name is first met; ["XV", 61]: chapter XV, paragraph 61, counted from
// 0), so a note about what happens there stays hidden until you have read it.
// A "first" note says only what is known the first time the name comes up.

export const SAMPLE_BOOKS = [
  {
    id: "alice", file: "books/alice.epub", spine: "ALICE", colour: 0x3f6fb5, height: 11,
    entries: [
      { id: "alice", name: "Alice", kind: "person", notes: [
        { at: "first", text: "A young girl on a riverbank, bored, sleepy and curious, with no time for a book without pictures or conversations." },
        { at: ["I", 4], text: "She follows a talking rabbit down its hole without a thought for how she will get out again." },
        { at: ["II", 10], text: "Eating and drinking keep changing her size, and she starts to wonder whether she is still the same person she was this morning." },
      ] },
      { id: "white-rabbit", name: "White Rabbit", aliases: ["Rabbit"], kind: "person", notes: [
        { at: "first", text: "A white rabbit with pink eyes." },
        { at: ["I", 2], text: "He wears a waistcoat, looks at a pocket-watch, and frets aloud that he will be late." },
        { at: ["IV", 1], text: "He mistakes Alice for his housemaid, Mary Ann, and sends her off to fetch his gloves and fan." },
        { at: ["XI", 12], text: "At the trial he serves as herald and reads out the accusation." },
      ] },
      { id: "dinah", name: "Dinah", kind: "person", notes: [
        { at: "first", text: "Alice's cat at home, whom Alice misses." },
        { at: ["III", 47], text: "Alice cannot help praising her, even to birds and mice, who would rather not hear about cats." },
      ] },
      { id: "mouse", name: "Mouse", kind: "person", notes: [
        { at: "first", text: "A Mouse swimming in the pool of tears." },
        { at: ["II", 28], text: "Very touchy on the subject of cats and dogs, and it promises to say why." },
      ] },
      { id: "dodo", name: "Dodo", kind: "person", notes: [
        { at: "first", text: "One of the birds and animals that have fallen into the pool of tears." },
        { at: ["III", 20], text: "It has everyone run a Caucus-race to get dry, and then declares that everybody has won." },
      ] },
      { id: "bill", name: "Bill", aliases: ["Lizard"], kind: "person", notes: [
        { at: "first", text: "One of the White Rabbit's helpers, sent for with a ladder." },
        { at: ["IV", 36], text: "A little lizard, sent down the chimney to get the giant Alice out of the Rabbit's house, and kicked out again at the top." },
      ] },
      { id: "caterpillar", name: "Caterpillar", kind: "person", notes: [
        { at: "first", text: "A large blue Caterpillar sitting on a mushroom, smoking a hookah, who wants to know who Alice is." },
        { at: ["V", 52], text: "He tells her that one side of the mushroom will make her grow taller, and the other side shorter." },
      ] },
      { id: "duchess", name: "Duchess", kind: "person", notes: [
        { at: "first", text: "Someone the White Rabbit is afraid of keeping waiting. She must have a temper." },
        { at: ["VI", 22], text: "Found nursing a baby in a kitchen thick with pepper." },
        { at: ["IX", 3], text: "Met again in a much better temper, she now finds a moral in everything." },
      ] },
      { id: "cheshire-cat", name: "Cheshire Cat", aliases: ["Cat"], kind: "person", notes: [
        { at: "first", text: "The Duchess's cat, which grins from ear to ear." },
        { at: ["VI", 82], text: "It can vanish slowly, from the tail to the grin, and the grin stays longest." },
      ] },
      { id: "march-hare", name: "March Hare", aliases: ["Hare"], kind: "person", notes: [
        { at: "first", text: "A hare who lives nearby. The Cheshire Cat says he is mad." },
        { at: ["VII", 60], text: "He and the Hatter keep up a tea-party that never ends, because for them it is always six o'clock." },
      ] },
      { id: "hatter", name: "Hatter", kind: "person", notes: [
        { at: "first", text: "A hatter who lives nearby. The Cheshire Cat says he is mad." },
        { at: ["VII", 38], text: "He asks a riddle at the tea-party and has no idea of the answer himself." },
        { at: ["XI", 15], text: "Called as the first witness at the trial." },
      ] },
      { id: "dormouse", name: "Dormouse", kind: "person", notes: [
        { at: "first", text: "A very sleepy dormouse at the tea-party, used as a cushion by the other two." },
      ] },
      { id: "queen", name: "Queen of Hearts", aliases: ["Queen"], kind: "person", notes: [
        { at: "first", text: "A queen who has asked the Duchess to play croquet." },
        { at: ["VIII", 19], text: "The fierce queen of a pack of playing cards, who calls for heads to come off at the smallest thing." },
      ] },
      { id: "king", name: "King of Hearts", aliases: ["King"], kind: "person", notes: [
        { at: "first", text: "The Queen's husband, one more card of the pack." },
        { at: ["VIII", 21], text: "He is much meeker than she is, and asks her to think again." },
        { at: ["XI", 2], text: "He is the judge at the trial, wearing his crown over his wig." },
      ] },
      { id: "knave", name: "Knave of Hearts", aliases: ["Knave"], kind: "person", notes: [
        { at: "first", text: "A card in the royal procession, carrying the King's crown on a cushion." },
        { at: ["XI", 12], text: "On trial for stealing the Queen's tarts." },
      ] },
      { id: "gryphon", name: "Gryphon", kind: "person", notes: [
        { at: "first", text: "A creature found lying asleep in the sun, which the Queen sends with Alice to hear the Mock Turtle's story." },
      ] },
      { id: "mock-turtle", name: "Mock Turtle", kind: "person", notes: [
        { at: "first", text: "Someone the Queen thinks Alice should see. Mock turtle soup, she says, is made from him." },
        { at: ["IX", 61], text: "A melancholy creature who sobs over his schooldays under the sea." },
      ] },
    ],
  },
  {
    id: "oz", file: "books/l-frank-baum_the-wonderful-wizard-of-oz.epub", spine: "OZ", colour: 0x3c9a52, height: 9,
    entries: [
      { id: "dorothy", name: "Dorothy", kind: "person", notes: [
        { at: "first", text: "A little girl living on a grey Kansas farm with her aunt and uncle and her dog, Toto." },
      ] },
      { id: "toto", name: "Toto", kind: "person", notes: [
        { at: "first", text: "Dorothy's little black dog. He is what keeps her from growing as grey as everything around her." },
      ] },
      { id: "aunt-em", name: "Aunt Em", kind: "person", notes: [
        { at: "first", text: "Dorothy's aunt, the farmer's wife." },
        { at: ["I", 2], text: "The sun and wind have worn her thin and grey, and she never smiles now." },
      ] },
      { id: "uncle-henry", name: "Uncle Henry", kind: "person", notes: [
        { at: "first", text: "Dorothy's uncle, a farmer." },
        { at: ["I", 3], text: "He works hard from morning till night, looks stern, and rarely speaks." },
      ] },
      { id: "kansas", name: "Kansas", kind: "place", notes: [
        { at: "first", text: "The flat grey prairie where Dorothy lives, where cyclones sweep across the land." },
      ] },
      { id: "munchkins", name: "Munchkins", aliases: ["Munchkin"], kind: "person", notes: [
        { at: "first", text: "The people whose land Dorothy's house has come down in, set free by its fall on a wicked witch." },
        { at: ["III", 11], text: "They live in the East, farm well, and love the colour blue." },
      ] },
      { id: "land-of-oz", name: "Land of Oz", kind: "place", notes: [
        { at: "first", text: "The land Dorothy's house comes down in. It has witches in it, good and wicked, one to each quarter." },
      ] },
      { id: "oz", name: "Oz", aliases: ["Great Oz", "Wizard", "Great Wizard", "Wizard of Oz"], kind: "person", notes: [
        { at: "first", text: "The Great Wizard, more powerful, the Witch of the North says, than all the witches together." },
        { at: ["II", 46], text: "If anyone can help Dorothy to get home, it is he." },
        { at: ["XV", 61], text: "Behind the screen he turns out to be an ordinary man from Omaha: a humbug with no real magic at all." },
      ] },
      { id: "emerald-city", name: "Emerald City", aliases: ["City of Emeralds"], kind: "place", notes: [
        { at: "first", text: "The city where the Great Wizard lives." },
        { at: ["II", 48], text: "It stands in the middle of the country, at the end of a road of yellow brick." },
        { at: ["X", 53], text: "Everyone inside wears green spectacles, locked on, so that the city's brightness will not blind them." },
      ] },
      { id: "scarecrow", name: "Scarecrow", kind: "person", notes: [
        { at: "first", text: "A scarecrow set up on a pole in a cornfield beside the road." },
        { at: ["III", 47], text: "He can talk and walk. He is stuffed with straw, and wishes he had some brains." },
      ] },
      { id: "tin-woodman", name: "Tin Woodman", aliases: ["Woodman"], kind: "person", notes: [
        { at: "first", text: "A man made all of tin, found rusted stiff in the forest." },
        { at: ["V", 27], text: "He sets out for the Emerald City to ask for a heart." },
      ] },
      { id: "lion", name: "Cowardly Lion", aliases: ["Lion"], kind: "person", notes: [
        { at: "first", text: "A huge lion who bounds out of the forest at the travellers." },
        { at: ["VI", 23], text: "He admits that he is a coward, and roars so that nobody finds out." },
        { at: ["VI", 39], text: "He joins them to ask Oz for courage." },
      ] },
      { id: "kalidahs", name: "Kalidahs", kind: "person", notes: [
        { at: "first", text: "Something in this part of the forest that the Lion is afraid of." },
        { at: ["VII", 20], text: "Monsters with bodies like bears and heads like tigers." },
      ] },
      { id: "wicked-witch", name: "Wicked Witch of the West", kind: "person", notes: [
        { at: "first", text: "A wicked witch who rules the country of the Winkies, in the West, and would make a slave of anyone who passed." },
        { at: ["XII", 10], text: "She has only one eye, but it sees as far as a telescope." },
      ] },
      { id: "winkies", name: "Winkies", kind: "person", notes: [
        { at: "first", text: "The people of the country in the West, ruled by the Wicked Witch." },
        { at: ["XII", 36], text: "They are not brave, but they have to do as she tells them." },
      ] },
      { id: "winged-monkeys", name: "Winged Monkeys", aliases: ["Monkeys"], kind: "person", notes: [
        { at: "first", text: "A band of flying monkeys who must obey whoever owns the Golden Cap." },
      ] },
      { id: "golden-cap", name: "Golden Cap", kind: "thing", notes: [
        { at: "first", text: "A cap that lets whoever wears it call the Winged Monkeys three times." },
      ] },
      { id: "silver-shoes", name: "Silver Shoes", caseless: true, kind: "thing", notes: [
        { at: "first", text: "The Wicked Witch of the East's shoes, still on her feet under the house." },
        { at: ["II", 34], text: "Dorothy has them now. There is some charm about them, but the Munchkins never knew what it was." },
        { at: ["XXIII", 28], text: "Glinda tells her the shoes can carry her anywhere in three steps: she only has to knock her heels together." },
      ] },
      { id: "glinda", name: "Glinda", kind: "person", notes: [
        { at: "first", text: "Someone who might know how to cross the desert." },
        { at: ["XVIII", 33], text: "The Good Witch of the South, kind to everyone and said to be beautiful." },
      ] },
    ],
  },
  {
    id: "treasure", file: "books/robert-louis-stevenson_treasure-island.epub", spine: "TREASURE", colour: 0xb23a2a, height: 13,
    entries: [
      { id: "jim", name: "Jim Hawkins", aliases: ["Jim", "Hawkins"], kind: "person", notes: [
        { at: "first", text: "The young narrator, whose father keeps the Admiral Benbow inn." },
      ] },
      { id: "admiral-benbow", name: "Admiral Benbow", kind: "place", notes: [
        { at: "first", text: "The inn on the coast that Jim's family keeps." },
      ] },
      { id: "billy-bones", name: "Billy Bones", aliases: ["Bill", "Billy"], kind: "person", notes: [
        { at: "first", text: "The captain, an old seaman lodging at the inn, as a man who once sailed with him calls him. He dreads a seafaring man with one leg." },
      ] },
      { id: "black-dog", name: "Black Dog", kind: "person", notes: [
        { at: "first", text: "The pale, tallowy man missing two fingers, who came to the inn asking for the captain, his old shipmate." },
      ] },
      { id: "pew", name: "Pew", kind: "person", notes: [
        { at: "first", text: "One of the gang that breaks into the inn at night." },
        { at: ["V", 17], text: "The blind beggar who came tapping down the road and gave the captain the black spot." },
      ] },
      { id: "livesey", name: "Doctor Livesey", aliases: ["Livesey", "Dr. Livesey"], kind: "person", notes: [
        { at: "first", text: "A doctor, one of the gentlemen who have asked for this story to be written." },
        { at: ["I", 24], text: "He is a magistrate too: calm, sharp, and not to be frightened with a knife." },
        { at: ["XVI", 0], text: "For a few chapters he takes over telling the story." },
      ] },
      { id: "trelawney", name: "Squire Trelawney", aliases: ["Trelawney"], kind: "person", notes: [
        { at: "first", text: "A squire, one of the gentlemen who have asked for this story to be written." },
        { at: ["VI", 26], text: "Rich and excitable. He decides on the spot to fit out a ship and sail for the treasure." },
        { at: ["VII", 6], text: "He cannot keep a secret." },
      ] },
      { id: "flint", name: "Captain Flint", aliases: ["Flint"], kind: "person", notes: [
        { at: "first", text: "A name from the captain's past, which he speaks of with horror." },
        { at: ["VI", 22], text: "The bloodthirstiest pirate that ever sailed, now dead." },
        { at: ["X", 20], text: "Long John Silver's parrot is named after him, and screams “Pieces of eight!”" },
      ] },
      { id: "bristol", name: "Bristol", kind: "place", notes: [
        { at: "first", text: "A port on the coast road from the inn." },
        { at: ["VI", 26], text: "The squire means to fit out a ship there." },
      ] },
      { id: "hispaniola", name: "Hispaniola", kind: "thing", notes: [
        { at: "first", text: "The schooner bought in Bristol for the voyage." },
      ] },
      { id: "silver", name: "Long John Silver", aliases: ["Long John", "Silver", "John Silver"], kind: "person", notes: [
        { at: "first", text: "The ship's cook the squire has found in Bristol: an old sailor who has lost a leg." },
        { at: ["VIII", 3], text: "He keeps the Spy-glass inn and gets about on a crutch as nimbly as a bird. Tall, strong and cheerful." },
        { at: ["XI", 0], text: "Hidden in the apple barrel, Jim learns that he was Flint's own quartermaster." },
      ] },
      { id: "smollett", name: "Captain Smollett", aliases: ["Smollett", "Cap’n Smollett"], kind: "person", notes: [
        { at: "first", text: "The captain of the Hispaniola." },
        { at: ["IX", 18], text: "Strict and plain-spoken. He likes neither the voyage nor the crew, and says so before they sail." },
      ] },
      { id: "israel-hands", name: "Israel Hands", aliases: ["Hands"], kind: "person", notes: [
        { at: "first", text: "One of the crew of the Hispaniola." },
        { at: ["X", 15], text: "The coxswain: careful, wily, experienced, and close to Long John Silver." },
      ] },
      { id: "ben-gunn", name: "Ben Gunn", kind: "person", notes: [
        { at: "first", text: "A wild, ragged man found living alone on the island." },
        { at: ["XV", 12], text: "He was marooned there three years ago, and dreams of a piece of cheese." },
      ] },
    ],
  },
];
