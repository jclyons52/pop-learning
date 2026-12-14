/* Pop Learning content pack — found / words.
   Data only: shared/content.js loads this file on demand and merges the keys.
   These are pictures to name, not decodable text, so they are not grapheme
   checked (an elephant is an elephant before it is readable). */
(function (global) {
  "use strict";
  var r = global.PopContentPacks || (global.PopContentPacks = {});
  r["found/words"] = {
    // Toddler & first words: [word, emoji]
    animals: [
      ["pig", "🐷"],
      ["cow", "🐄"],
      ["dog", "🐶"],
      ["cat", "🐱"],
      ["bird", "🐦"],
      ["duck", "🦆"],
      ["frog", "🐸"],
      ["horse", "🐴"],
      ["monkey", "🐵"],
      ["lion", "🦁"],
      ["tiger", "🐯"],
      ["bear", "🐻"],
      ["fish", "🐟"],
      ["sheep", "🐑"],
      ["mouse", "🐭"],
      ["elephant", "🐘"],
    ],
    // Colours: [name, hex]
    colors: [
      ["red", "#ff4d4d"],
      ["blue", "#4d94ff"],
      ["yellow", "#ffcc00"],
      ["green", "#33cc33"],
      ["orange", "#ff9933"],
      ["purple", "#9933ff"],
      ["pink", "#ff66b3"],
      ["brown", "#8b4513"],
      ["black", "#000000"],
      ["white", "#ffffff"],
    ],
    // First words: the everyday objects plus the animal set
    firstWords: [
      ["apple", "🍎"],
      ["car", "🚗"],
      ["ball", "⚽"],
      ["bed", "🛏️"],
      ["shoe", "👟"],
      ["hat", "🎩"],
      ["book", "📕"],
      ["milk", "🥛"],
      ["tree", "🌳"],
      ["sun", "☀️"],
      ["moon", "🌙"],
      ["star", "⭐"],
      ["house", "🏠"],
      ["train", "🚂"],
      ["boat", "⛵"],
      ["pig", "🐷"],
      ["cow", "🐄"],
      ["dog", "🐶"],
      ["cat", "🐱"],
      ["bird", "🐦"],
      ["duck", "🦆"],
      ["frog", "🐸"],
      ["horse", "🐴"],
      ["monkey", "🐵"],
      ["lion", "🦁"],
      ["tiger", "🐯"],
      ["bear", "🐻"],
      ["fish", "🐟"],
      ["sheep", "🐑"],
      ["mouse", "🐭"],
      ["elephant", "🐘"],
    ],
  };
})(window);
