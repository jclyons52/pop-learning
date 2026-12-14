/* Pop Learning content pack — y12 / reading.
   Data only: shared/content.js loads this file on demand and merges the keys.
   Longer decodable text: vowel teams, r-controlled vowels, first heart words. */
(function (global) {
  "use strict";
  var r = global.PopContentPacks || (global.PopContentPacks = {});
  r["y12/reading"] = {
    sightSets: [
      [
        ["because", "We ran home because it was raining."],
        ["people", "Lots of people come to the show."],
        ["water", "The water is cold."],
        ["where", "Where is my coat?"],
        ["there", "There is a bird in the tree."],
        ["their", "They like their new hats."],
        ["could", "I could see the sea."],
        ["would", "Would you like a drink?"],
        ["should", "We should go to bed."],
        ["friend", "My friend has a dog."],
        ["school", "I walk to school."],
        ["every", "Every day we read a book."],
        ["other", "The other cat is black."],
        ["mother", "My mother has a red car."],
        ["father", "My father can cook."],
        ["brother", "My brother is six."],
        ["sister", "My sister can sing."],
        ["great", "We had a great day."],
        ["laugh", "We laugh at the joke."],
        ["answer", "I know the answer."],
      ],
      [
        ["both", "Both dogs can run."],
        ["first", "I was first in the race."],
        ["last", "The last bus is here."],
        ["never", "I never eat jam."],
        ["only", "Only one cake is left."],
        ["own", "I can tie my own shoes."],
        ["cold", "The snow is cold."],
        ["told", "Mum told me a story."],
        ["hold", "Hold my hand."],
        ["most", "Most birds can fly."],
        ["wash", "Wash your hands."],
        ["watch", "We watch the rain."],
        ["says", "Dad says it is time."],
        ["sure", "I am sure it is here."],
        ["through", "We went through the gate."],
        ["thought", "I thought it was a cat."],
        ["young", "The young pup can play."],
        ["love", "I love my cat."],
        ["hour", "We read for one hour."],
        ["heart", "My heart is beating fast."],
      ],
    ],

    sentences: [
      "We went down the track to the shop.",
      "The bright star was in the dark sky.",
      "Mum said we can play in the rain.",
      "My friend has a green frog in a jar.",
      "I can hear the birds in the tree.",
      "The train stops at the small shop.",
      "We should wash our hands before lunch.",
      "Where is the blue coat I had today?",
    ],

    stories: [
      {
        lines: [
          "Sam and Pip went to the park.",
          "They took a red ball.",
          "The ball went in the pond.",
          "A duck swam and got it back.",
        ],
        q: "Where did the ball go?",
        options: ["in the pond", "up a tree", "in the car"],
        answer: 0,
      },
      {
        lines: [
          "Mia has a new bike.",
          "It is bright green.",
          "She rides it to the shop.",
          "She buys a big red apple.",
        ],
        q: "What colour is the bike?",
        options: ["green", "blue", "red"],
        answer: 0,
      },
      {
        lines: [
          "The little hen found a seed.",
          "She dug and dug in the soil.",
          "Then the rain came down.",
          "A green shoot grew from the seed.",
        ],
        q: "What did the hen find?",
        options: ["a seed", "a worm", "a rock"],
        answer: 0,
      },
      {
        lines: [
          "Dad and I made a cake.",
          "We put in eggs and milk.",
          "The cake was hot and sweet.",
          "We ate it with our tea.",
        ],
        q: "What did they make?",
        options: ["a cake", "a pie", "a soup"],
        answer: 0,
      },
      {
        lines: [
          "Tom has a small boat.",
          "He rows it on the lake.",
          "A big fish jumps up.",
          "Tom smiles and rows home.",
        ],
        q: "What does Tom have?",
        options: ["a boat", "a bike", "a kite"],
        answer: 0,
      },
    ],
  };
})(window);
