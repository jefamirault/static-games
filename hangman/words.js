// Hangman word list: original, family-friendly, grouped by category (the
// category is shown as the hint). Every word is 4–10 lowercase letters a–z
// and appears once in the whole list; test/hangman.test.js checks both.
// No DOM: in the browser it's window.HangmanWords, in Node require() it.
(function (root) {
  const CATEGORIES = {
    'Animals': [
      'badger', 'beaver', 'bison', 'camel', 'cheetah', 'chicken', 'donkey', 'dolphin',
      'eagle', 'falcon', 'ferret', 'flamingo', 'gecko', 'giraffe', 'goose', 'gorilla',
      'hamster', 'hedgehog', 'horse', 'jaguar', 'kangaroo', 'koala', 'leopard', 'lizard',
      'lobster', 'monkey', 'moose', 'octopus', 'ostrich', 'otter', 'panda', 'parrot',
      'peacock', 'penguin', 'rabbit', 'raccoon', 'reindeer', 'squirrel', 'tiger', 'walrus',
      'zebra', 'turtle'
    ],
    'Food': [
      'apple', 'avocado', 'bagel', 'banana', 'biscuit', 'broccoli', 'butter', 'carrot',
      'cereal', 'cheese', 'cherry', 'cookie', 'cracker', 'cucumber', 'cupcake', 'dumpling',
      'garlic', 'grape', 'hotdog', 'lemon', 'lettuce', 'mango', 'muffin', 'noodle',
      'omelet', 'onion', 'pancake', 'pasta', 'peach', 'peanut', 'pepper', 'pickle',
      'pizza', 'popcorn', 'potato', 'pretzel', 'pumpkin', 'sandwich', 'tomato', 'waffle',
      'yogurt', 'spinach'
    ],
    'Around town': [
      'airport', 'bakery', 'bank', 'bridge', 'cafe', 'castle', 'church', 'cinema',
      'clinic', 'college', 'factory', 'farm', 'firehouse', 'garage', 'harbor', 'hospital',
      'hotel', 'library', 'lighthouse', 'market', 'museum', 'office', 'park', 'pharmacy',
      'playground', 'pool', 'school', 'stadium', 'station', 'street', 'temple', 'theater',
      'tower', 'village', 'gallery', 'fountain', 'bookstore', 'diner', 'skatepark', 'aquarium',
      'mall', 'plaza'
    ],
    'Around the house': [
      'basket', 'bathtub', 'blanket', 'bucket', 'candle', 'carpet', 'chair', 'clock',
      'closet', 'couch', 'cupboard', 'curtain', 'drawer', 'faucet', 'fridge', 'kettle',
      'ladder', 'lamp', 'mirror', 'oven', 'pillow', 'plate', 'shelf', 'shower',
      'spoon', 'stairs', 'table', 'teapot', 'toaster', 'towel', 'window', 'doorbell',
      'mailbox', 'hammer', 'scissors', 'sponge', 'stapler', 'pencil', 'envelope', 'umbrella',
      'backpack', 'notebook'
    ],
    'Nature': [
      'acorn', 'beach', 'blossom', 'branch', 'canyon', 'cave', 'cliff', 'cloud',
      'coral', 'desert', 'forest', 'glacier', 'island', 'jungle', 'lake', 'leaf',
      'meadow', 'moon', 'mountain', 'mushroom', 'ocean', 'pebble', 'pinecone', 'planet',
      'prairie', 'rainbow', 'river', 'sunset', 'sunflower', 'thunder', 'valley', 'volcano',
      'waterfall', 'wave', 'willow', 'snowflake', 'tulip', 'daisy', 'comet', 'breeze',
      'pond', 'puddle'
    ],
    'Sports and games': [
      'archery', 'baseball', 'bowling', 'boxing', 'chess', 'cricket', 'cycling', 'diving',
      'dominoes', 'football', 'frisbee', 'golf', 'hockey', 'hopscotch', 'jigsaw', 'karate',
      'kayak', 'marbles', 'puzzle', 'rowing', 'rugby', 'running', 'sailing', 'skating',
      'skiing', 'soccer', 'softball', 'surfing', 'swimming', 'tennis', 'trampoline', 'volleyball',
      'wrestling', 'yoyo', 'checkers', 'juggling', 'climbing', 'fencing', 'hiking', 'judo'
    ],
    'Jobs': [
      'actor', 'artist', 'astronaut', 'author', 'baker', 'barber', 'builder', 'butcher',
      'captain', 'carpenter', 'cashier', 'chef', 'coach', 'dancer', 'dentist', 'doctor',
      'driver', 'editor', 'engineer', 'farmer', 'florist', 'gardener', 'janitor', 'judge',
      'lawyer', 'mechanic', 'musician', 'nurse', 'painter', 'pilot', 'plumber', 'poet',
      'professor', 'sailor', 'scientist', 'teacher', 'tailor', 'waiter', 'writer', 'zookeeper'
    ],
    'Clothing': [
      'apron', 'belt', 'blouse', 'boots', 'bracelet', 'cardigan', 'cloak', 'collar',
      'costume', 'dress', 'earmuffs', 'glove', 'goggles', 'hoodie', 'jacket', 'jeans',
      'kimono', 'mittens', 'necklace', 'overalls', 'pajamas', 'parka', 'poncho', 'raincoat',
      'sandals', 'scarf', 'shirt', 'shorts', 'skirt', 'slippers', 'sneakers', 'socks',
      'sweater', 'tuxedo', 'uniform', 'vest', 'beanie', 'bonnet', 'helmet', 'sombrero'
    ],
    'Music': [
      'accordion', 'anthem', 'ballad', 'banjo', 'bass', 'cello', 'chorus', 'clarinet',
      'concert', 'cymbal', 'drum', 'fiddle', 'flute', 'guitar', 'harmonica', 'harp',
      'lullaby', 'lyrics', 'melody', 'microphone', 'orchestra', 'piano', 'rhythm', 'saxophone',
      'singer', 'song', 'tambourine', 'tempo', 'trombone', 'trumpet', 'tuba', 'ukulele',
      'violin', 'whistle', 'xylophone', 'choir', 'keyboard', 'harmony', 'opera', 'stage'
    ],
    'Getting around': [
      'airplane', 'ambulance', 'bicycle', 'boat', 'bulldozer', 'canoe', 'carriage', 'ferry',
      'firetruck', 'glider', 'helicopter', 'jeep', 'minivan', 'monorail', 'motorbike', 'raft',
      'rocket', 'sailboat', 'scooter', 'sled', 'spaceship', 'skateboard', 'submarine', 'subway',
      'taxi', 'tractor', 'trailer', 'train', 'tram', 'truck', 'tugboat', 'unicycle',
      'wagon', 'yacht', 'balloon', 'gondola', 'trolley', 'crossing', 'passport', 'suitcase'
    ]
  };

  // Flat list of { word, category }, in a fixed order (the order matters:
  // the "used" set is stored as words, but tests index into it).
  const WORDS = [];
  Object.keys(CATEGORIES).forEach(function (category) {
    CATEGORIES[category].forEach(function (word) { WORDS.push({ word: word, category: category }); });
  });

  const api = { CATEGORIES: CATEGORIES, WORDS: WORDS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HangmanWords = api;
})(this);
