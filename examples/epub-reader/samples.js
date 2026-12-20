// The sample shelf: three public-domain books (from Standard Ebooks' sources,
// built into EPUBs without their pictures) and, for each, a handful of
// entries written ahead of time. These stand in for entries an AI would
// write: each note has the place from which it may be shown ("first": where
// the name is first met; ["XV", 61]: chapter XV, paragraph 61, counted from
// 0), so a note about what happens there stays hidden until you have read it.

export const SAMPLE_BOOKS = [
  {
    id: "alice", file: "books/alice.epub", spine: "ALICE", colour: 0x3f6fb5, height: 11,
    entries: [
      { id: "alice", name: "Alice", kind: "person", notes: [
        { at: "first", text: "A young girl who, bored on a riverbank, follows a talking rabbit down a hole into a very odd world. Curious, polite, and quick to argue with nonsense." },
        { at: ["II", 10], text: "Eating and drinking keep changing her size, and she starts to wonder whether she is still the same person she was this morning." },
      ] },
      { id: "white-rabbit", name: "White Rabbit", aliases: ["Rabbit"], kind: "person", notes: [
        { at: "first", text: "A white rabbit with pink eyes, a waistcoat and a pocket-watch, always fretting that he is late." },
        { at: ["IV", 1], text: "He mistakes Alice for his housemaid, Mary Ann, and sends her off to fetch his gloves and fan." },
        { at: ["XI", 12], text: "At the trial he serves as herald and reads out the accusation." },
      ] },
      { id: "dinah", name: "Dinah", kind: "person", notes: [
        { at: "first", text: "Alice's cat at home. Alice misses her and keeps mentioning her, mostly to creatures who would rather not hear about cats." },
      ] },
      { id: "mouse", name: "Mouse", kind: "person", notes: [
        { at: "first", text: "A Mouse swimming in the pool of tears. Very touchy on the subject of cats and dogs." },
      ] },
      { id: "dodo", name: "Dodo", kind: "person", notes: [
        { at: "first", text: "A Dodo who sets everyone running a Caucus-race to get dry, after which everybody has won." },
      ] },
      { id: "bill", name: "Bill", aliases: ["Lizard"], kind: "person", notes: [
        { at: "first", text: "A small lizard, sent down the chimney to get the giant Alice out of the Rabbit's house." },
      ] },
      { id: "caterpillar", name: "Caterpillar", kind: "person", notes: [
        { at: "first", text: "A large blue Caterpillar sitting on a mushroom, smoking a hookah, who wants to know who Alice is." },
        { at: ["V", 52], text: "He tells her that one side of the mushroom will make her grow taller, and the other side shorter." },
      ] },
      { id: "duchess", name: "Duchess", kind: "person", notes: [
        { at: "first", text: "A Duchess nursing a howling baby in a kitchen thick with pepper." },
        { at: ["IX", 3], text: "Met again in a much better temper, she now finds a moral in everything." },
      ] },
      { id: "cheshire-cat", name: "Cheshire Cat", aliases: ["Cat"], kind: "person", notes: [
        { at: "first", text: "A grinning cat that can vanish slowly, leaving only its grin behind." },
      ] },
      { id: "march-hare", name: "March Hare", aliases: ["Hare"], kind: "person", notes: [
        { at: "first", text: "A hare who lives nearby. With the Hatter he keeps up a tea-party where it is always six o'clock." },
      ] },
      { id: "hatter", name: "Hatter", kind: "person", notes: [
        { at: "first", text: "A hatter at a never-ending tea-party, full of riddles that have no answers." },
        { at: ["XI", 15], text: "Called as the first witness at the trial." },
      ] },
      { id: "dormouse", name: "Dormouse", kind: "person", notes: [
        { at: "first", text: "A very sleepy dormouse at the tea-party, used as a cushion by the other two." },
      ] },
      { id: "queen", name: "Queen of Hearts", aliases: ["Queen"], kind: "person", notes: [
        { at: "first", text: "The fierce queen of a pack of playing cards, who calls for heads to come off at the smallest thing." },
      ] },
      { id: "king", name: "King of Hearts", aliases: ["King"], kind: "person", notes: [
        { at: "first", text: "The Queen's husband, a much meeker card than she is." },
        { at: ["XI", 2], text: "He is the judge at the trial, wearing his crown over his wig." },
      ] },
      { id: "knave", name: "Knave of Hearts", aliases: ["Knave"], kind: "person", notes: [
        { at: "first", text: "A card in the royal procession, carrying the King's crown on a cushion." },
        { at: ["XI", 12], text: "On trial for stealing the Queen's tarts." },
      ] },
      { id: "gryphon", name: "Gryphon", kind: "person", notes: [
        { at: "first", text: "A gryphon the Queen sends to take Alice to hear the Mock Turtle's story." },
      ] },
      { id: "mock-turtle", name: "Mock Turtle", kind: "person", notes: [
        { at: "first", text: "A melancholy creature who sighs over the lessons he had at school, under the sea." },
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
        { at: "first", text: "Dorothy's aunt, worn thin and grey by the prairie. She never smiles." },
      ] },
      { id: "uncle-henry", name: "Uncle Henry", kind: "person", notes: [
        { at: "first", text: "Dorothy's uncle, a farmer who works hard from morning till night and rarely speaks." },
      ] },
      { id: "kansas", name: "Kansas", kind: "place", notes: [
        { at: "first", text: "The flat grey prairie where Dorothy lives, where cyclones sweep across the land." },
      ] },
      { id: "munchkins", name: "Munchkins", aliases: ["Munchkin"], kind: "person", notes: [
        { at: "first", text: "The small people of the East of this land, who all dress in blue." },
      ] },
      { id: "land-of-oz", name: "Land of Oz", kind: "place", notes: [
        { at: "first", text: "The land Dorothy's house comes down in: four countries around a green city in the middle." },
      ] },
      { id: "oz", name: "Oz", aliases: ["Great Oz", "Wizard", "Great Wizard", "Wizard of Oz"], kind: "person", notes: [
        { at: "first", text: "The great Wizard who rules from the Emerald City. Everyone says that if anyone can help Dorothy get home, he can." },
        { at: ["XV", 61], text: "Behind the screen he turns out to be an ordinary man from Omaha: a humbug with no real magic at all." },
      ] },
      { id: "emerald-city", name: "Emerald City", aliases: ["City of Emeralds"], kind: "place", notes: [
        { at: "first", text: "The green city at the centre of the land, where the Wizard lives." },
        { at: ["X", 51], text: "Everyone inside wears green spectacles, locked on, so that the city's brightness will not blind them." },
      ] },
      { id: "scarecrow", name: "Scarecrow", kind: "person", notes: [
        { at: "first", text: "A scarecrow stuffed with straw, stuck on a pole in a cornfield, who wishes he had some brains." },
      ] },
      { id: "tin-woodman", name: "Tin Woodman", aliases: ["Woodman"], kind: "person", notes: [
        { at: "first", text: "A man made all of tin, found rusted stiff in the forest. He longs for a heart." },
      ] },
      { id: "lion", name: "Cowardly Lion", aliases: ["Lion"], kind: "person", notes: [
        { at: "first", text: "A huge lion who roars at everyone, but admits that he is a coward. He wants courage." },
      ] },
      { id: "kalidahs", name: "Kalidahs", kind: "person", notes: [
        { at: "first", text: "Monsters with bodies like bears and heads like tigers." },
      ] },
      { id: "wicked-witch", name: "Wicked Witch of the West", kind: "person", notes: [
        { at: "first", text: "A wicked witch who rules the yellow country of the Winkies, in the West." },
        { at: ["XII", 10], text: "She has only one eye, but it sees as far as a telescope." },
      ] },
      { id: "winkies", name: "Winkies", kind: "person", notes: [
        { at: "first", text: "The people of the yellow country in the West." },
      ] },
      { id: "winged-monkeys", name: "Winged Monkeys", aliases: ["Monkeys"], kind: "person", notes: [
        { at: "first", text: "A band of flying monkeys who must obey whoever owns the Golden Cap." },
      ] },
      { id: "golden-cap", name: "Golden Cap", kind: "thing", notes: [
        { at: "first", text: "A cap that lets whoever wears it call the Winged Monkeys three times." },
      ] },
      { id: "silver-shoes", name: "Silver Shoes", kind: "thing", notes: [
        { at: "first", text: "The Wicked Witch of the East's silver shoes, which Dorothy takes to wear. There is said to be a charm about them, but nobody knows what it is." },
        { at: ["XXIII", 28], text: "Glinda tells her the shoes can carry her anywhere in three steps: she only has to knock her heels together." },
      ] },
      { id: "glinda", name: "Glinda", kind: "person", notes: [
        { at: "first", text: "The Good Witch of the South, said to be the kindest of all the witches." },
      ] },
    ],
  },
  {
    id: "treasure", file: "books/robert-louis-stevenson_treasure-island.epub", spine: "TREASURE", colour: 0xb23a2a, height: 13,
    entries: [
      { id: "jim", name: "Jim Hawkins", aliases: ["Jim", "Hawkins"], kind: "person", notes: [
        { at: "first", text: "The young narrator, who helps his mother run the Admiral Benbow inn." },
      ] },
      { id: "admiral-benbow", name: "Admiral Benbow", kind: "place", notes: [
        { at: "first", text: "The inn on the coast that Jim's family keeps." },
      ] },
      { id: "billy-bones", name: "Billy Bones", aliases: ["Bill", "Billy"], kind: "person", notes: [
        { at: "first", text: "An old sea-dog lodging at the inn, with a sabre scar, a sea-chest and a dread of a seafaring man with one leg." },
      ] },
      { id: "black-dog", name: "Black Dog", kind: "person", notes: [
        { at: "first", text: "A pale, tallowy man missing two fingers, who comes asking for the captain." },
      ] },
      { id: "pew", name: "Pew", kind: "person", notes: [
        { at: "first", text: "A blind beggar who comes tapping down the road and hands over the black spot." },
      ] },
      { id: "livesey", name: "Doctor Livesey", aliases: ["Livesey", "Dr. Livesey"], kind: "person", notes: [
        { at: "first", text: "The local doctor and magistrate: calm, sharp and brave." },
        { at: ["XVI", 0], text: "For a few chapters he takes over telling the story." },
      ] },
      { id: "trelawney", name: "Squire Trelawney", aliases: ["Trelawney"], kind: "person", notes: [
        { at: "first", text: "A rich, excitable local squire who cannot keep a secret." },
        { at: ["VI", 26], text: "He decides on the spot to fit out a ship and sail for the treasure." },
      ] },
      { id: "flint", name: "Captain Flint", aliases: ["Flint"], kind: "person", notes: [
        { at: "first", text: "A notorious pirate captain, long dead, whose buried treasure everyone is after." },
        { at: ["X", 20], text: "Long John Silver's parrot is named after him, and screams “Pieces of eight!”" },
      ] },
      { id: "bristol", name: "Bristol", kind: "place", notes: [
        { at: "first", text: "The port where the ship is fitted out and her crew is found." },
      ] },
      { id: "hispaniola", name: "Hispaniola", kind: "thing", notes: [
        { at: "first", text: "The schooner bought in Bristol for the voyage." },
      ] },
      { id: "silver", name: "Long John Silver", aliases: ["Long John", "Silver", "John Silver"], kind: "person", notes: [
        { at: "first", text: "A ship's cook with one leg, a crutch and a parrot: cheerful, clever and liked by everyone." },
        { at: ["XI", 0], text: "Hidden in the apple barrel, Jim hears him plotting mutiny. He was Flint's quartermaster." },
      ] },
      { id: "smollett", name: "Captain Smollett", aliases: ["Smollett", "Cap’n Smollett"], kind: "person", notes: [
        { at: "first", text: "The strict, honest captain of the Hispaniola, who dislikes the voyage and the crew from the start." },
      ] },
      { id: "israel-hands", name: "Israel Hands", aliases: ["Hands"], kind: "person", notes: [
        { at: "first", text: "The coxswain, an old shipmate of Silver's." },
      ] },
      { id: "ben-gunn", name: "Ben Gunn", kind: "person", notes: [
        { at: "first", text: "A wild, ragged man marooned on the island three years ago, who dreams of a piece of cheese." },
      ] },
    ],
  },
];
