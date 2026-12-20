// Typing Speed passages: original, written for this game. Plain ASCII only
// (straight quotes, no dashes or ellipsis characters), so every character can
// be typed on any keyboard; test/typing.test.js checks it. In the browser
// they're on window.TypingPassages.
(function (root) {
  const PASSAGES = [
    'The old lighthouse keeper climbed the spiral stairs every evening at dusk. He counted the steps out loud, even though he had known the number for forty years. At the top, he wiped the glass, lit the lamp, and watched the boats find their way home.',
    'Bread dough is patient. Mix flour, water, salt and a little yeast, then leave it alone for a few hours. When you come back, it will have doubled in size and filled the kitchen with a warm, sour smell.',
    'Our neighbor keeps bees in three white boxes at the end of her garden. On sunny afternoons the air above them hums like a quiet engine. Every September she leaves a jar of honey on our front step with a handwritten label.',
    'A good map does not show everything. It leaves out the parked cars, the puddles and the pigeons, and keeps only what helps you get from here to there. Deciding what to leave out is most of the work.',
    'The night train left the city at eleven and rolled north through the dark. Most of the passengers fell asleep before the first stop. A small boy by the window stayed awake, counting the lights of farms as they slid past.',
    'Tomatoes taste best when they ripen on the vine in late summer. Pick one that is warm from the sun, slice it thick, and add a pinch of salt. Nothing else is needed, and nothing else would make it better.',
    'Chess players often say that a bad plan is better than no plan at all. A player with a plan moves with purpose, even when the plan is wrong. A player without one simply waits for something to go wrong.',
    'The library opened at nine, but a line had formed by half past eight. It was the first day of the summer reading club, and the prize for finishing ten books was a bright yellow badge. Nobody wanted to be last.',
    'Snow fell all night and covered the town in a thick, quiet blanket. In the morning the streets were empty except for a single fox, trotting down the middle of the road as if it owned the place.',
    'When you learn to ride a bicycle, the hardest part is believing that going faster will make you steadier. It feels wrong until the moment it works. After that, you never quite forget how it felt.',
    'The museum guard had walked past the same painting thousands of times. One rainy Tuesday he stopped and really looked at it for the first time. He noticed a tiny dog in the corner that he had never seen before.',
    'Clouds are made of countless drops of water, each one too small to fall. When the drops bump into each other, they join and grow heavier. Eventually they are big enough to fall, and we call it rain.',
    'Grandpa fixed the kitchen radio with a paper clip and a strip of tape. It crackled for a moment, then music filled the room. He bowed as if he had just played the song himself, and we all clapped.',
    'Writing a letter by hand takes longer than sending a message, and that is the point. You choose each word with care because you cannot delete it. The person who opens it can tell that you took your time.',
    'The marathon runners passed our corner just after ten. Some waved, some grimaced, and one man in a banana costume stopped to high-five every child on the curb. He was not fast, but he was clearly having the best day.',
    'Octopuses are clever animals. They can open jars, squeeze through tiny gaps and change color in the blink of an eye. Some have even been seen carrying coconut shells to use as portable shelters.',
    'Before the storm, the air went still and the birds went quiet. The sky turned a strange green, and the first fat drops hit the dusty road. Then the wind arrived all at once, and everyone ran for cover.',
    'A small garden can feed a family for much of the year. Beans climb the fence, squash sprawls across the ground and herbs fill the gaps between stones. The trick is to plant a little at a time, not everything at once.',
    'The band had practiced in the garage for months. On the night of the school concert, the drummer dropped a stick in the first song. He caught it on the bounce, never missed a beat, and the crowd went wild.',
    'Mountains look close on a clear day, but they are farther than they seem. Hikers learn to start early, carry more water than they think they need, and turn back when the weather changes. The summit will still be there next year.',
    'The cat sat in the exact center of the sunny patch on the floor. As the afternoon passed and the sun moved, so did the cat, one slow step at a time. By evening it had crossed the whole room without ever really waking up.',
    'Learning a new language is like walking into a dark room and slowly finding the light switches. At first everything is confusing. Then one word clicks, then another, and one day you realize you have been dreaming in it.'
  ];

  const api = { PASSAGES: PASSAGES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TypingPassages = api;
})(this);
