/* Pop Learning content pack — found / maths.
   Data only: shared/content.js loads this file on demand and merges the keys.
   The number games read the same three keys in every band, so this pack is the
   same set in each band folder — keeping it per band means a band's content is
   still self-contained (and swappable) when the games start reading band keys. */
(function (global) {
  "use strict";
  var r = global.PopContentPacks || (global.PopContentPacks = {});
  r["found/maths"] = {
    // Number words 1..20
    numberWords: [
      "one",
      "two",
      "three",
      "four",
      "five",
      "six",
      "seven",
      "eight",
      "nine",
      "ten",
      "eleven",
      "twelve",
      "thirteen",
      "fourteen",
      "fifteen",
      "sixteen",
      "seventeen",
      "eighteen",
      "nineteen",
      "twenty",
    ],
    // Object emojis used for counting/quantity games
    countObjects: [
      "🍎",
      "⭐",
      "🐟",
      "🎈",
      "🍓",
      "🐤",
      "🌸",
      "🚗",
      "🐞",
      "🍊",
      "🦋",
      "🐠",
      "🌼",
      "🍇",
      "🐧",
      "🍪",
      "🌟",
      "🐬",
      "🍉",
      "🐝",
    ],
    // Shapes: the names apps/shapes.html has SVGs for
    shapes: [
      { name: "circle" },
      { name: "square" },
      { name: "triangle" },
      { name: "rectangle" },
      { name: "star" },
      { name: "heart" },
    ],
  };
})(window);
